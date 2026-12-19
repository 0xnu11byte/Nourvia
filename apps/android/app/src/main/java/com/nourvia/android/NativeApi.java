package com.nourvia.android;

import android.util.Base64;
import androidx.webkit.JavaScriptReplyProxy;
import org.json.JSONObject;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;
import okhttp3.*;

/** HTTPS transport for the existing JS contracts. No cookies or token storage. */
final class NativeApi {
    private static final int MAX_JSON = 64000, MAX_PHOTO = 5000000, MAX_RESPONSE = 16 * 1024 * 1024;
    private static final Pattern ID = Pattern.compile("[A-Za-z0-9_-]{1,100}");
    private static final String RECORD = "[A-Za-z0-9_-]{1,100}";
    private static final Map<String, Pattern> ROUTES = new java.util.HashMap<>();
    static {
        ROUTES.put("GET", Pattern.compile("/(?:health|services|batches|operations|impact|batches/"+RECORD+"(?:/reviews|/evidence)?|trips/"+RECORD+"|recovery/"+RECORD+")"));
        ROUTES.put("POST", Pattern.compile("/(?:auth/(?:login|register|register/confirm|challenge)|forecasts|services|batches|batches/"+RECORD+"/(?:reviews|evidence)|uploads|requests|plans|reservations|trips/"+RECORD+"/(?:accept|decline|pickup|cancel|delay)|receipts|recovery|recovery/"+RECORD+"/(?:accept|decline|collect|process)|ai/(?:chat|screen|proposals/"+RECORD+"/confirm))"));
        ROUTES.put("PATCH", Pattern.compile("/requests/"+RECORD));
        ROUTES.put("PUT", Pattern.compile("/volunteers/me/availability"));
    }
    private final OkHttpClient http = new OkHttpClient.Builder()
        .connectTimeout(20, TimeUnit.SECONDS).callTimeout(65,TimeUnit.SECONDS)
        .readTimeout(60,TimeUnit.SECONDS).writeTimeout(60,TimeUnit.SECONDS)
        .followRedirects(false).followSslRedirects(false).retryOnConnectionFailure(false)
        .cookieJar(CookieJar.NO_COOKIES).build();
    private final HttpUrl base;
    private final String prefix;
    private final Map<String, Call> inFlight = new ConcurrentHashMap<>();
    private final Map<String, Grant> grants = new ConcurrentHashMap<>();
    private static final class Grant {
        final long expiry; final String mime; final int length;
        Grant(long expiry, String mime, int length) { this.expiry=expiry; this.mime=mime; this.length=length; }
    }

    NativeApi(JSONObject config) {
        HttpUrl parsed = HttpUrl.parse(config.optString("apiUrl"));
        if (!"api".equals(config.optString("mode")) || parsed == null || !parsed.isHttps()
            || !parsed.username().isEmpty() || !parsed.password().isEmpty()
            || parsed.query() != null || parsed.fragment() != null) parsed = null;
        base=parsed;
        prefix=parsed == null ? "" : parsed.encodedPath().replaceAll("/+$","");
    }

    void receive(String message, JavaScriptReplyProxy reply, android.app.Activity activity) {
        String id="";
        try {
            if(message == null || message.length() > 7000000) throw new IOException("Request too large");
            JSONObject input=new JSONObject(message);
            id=input.getString("id");
            if(!ID.matcher(id).matches())throw new IOException("Invalid request ID");
            if("cancel".equals(input.optString("type"))) {
                Call c=inFlight.remove(id); if(c!=null)c.cancel(); return;
            }
            if(inFlight.size()>=16||inFlight.containsKey(id))throw new IOException("Too many requests");
            final String requestId=id;
            String method=input.getString("method");
            HttpUrl url=HttpUrl.parse(input.getString("url"));
            if(url==null||!url.isHttps()||!url.username().isEmpty()||!url.password().isEmpty()||url.fragment()!=null)
                throw new IOException("Only HTTPS requests are allowed");
            JSONObject headers=input.optJSONObject("headers");
            if(headers==null)headers=new JSONObject();
            String mime=headers.optString("content-type"), auth=headers.optString("authorization"), idem=headers.optString("idempotency-key");
            grants.entrySet().removeIf(e->e.getValue().expiry <= System.currentTimeMillis());
            Grant grant=grants.get(url.toString());
            boolean upload="PUT".equals(method)&&grant!=null;
            String path=upload?"":authorizedPath(url,method);
            byte[] bytes;
            if(upload) {
                if(!mime.equals(grant.mime)||!auth.isEmpty()||!idem.isEmpty()||!"base64".equals(input.optString("encoding")))
                    throw new IOException("Invalid photo upload");
                bytes=Base64.decode(input.getString("body"),Base64.DEFAULT);
                if(bytes.length!=grant.length||bytes.length>MAX_PHOTO)throw new IOException("Invalid photo size");
            } else {
                if(!"text".equals(input.optString("encoding")))throw new IOException("Expected JSON");
                bytes=input.optString("body").getBytes(StandardCharsets.UTF_8);
                if(bytes.length>MAX_JSON)throw new IOException("JSON exceeds 64000 bytes");
                if(!"GET".equals(method)&&!"application/json".equals(mime))throw new IOException("Expected Content-Type application/json");
                if(!path.startsWith("/auth/") && !auth.startsWith("Bearer "))throw new IOException("Access token required");
                if(!path.startsWith("/auth/") && !"GET".equals(method) && idem.isEmpty())throw new IOException("Idempotency key required");
                if(path.startsWith("/auth/") && (!auth.isEmpty()||!idem.isEmpty()))throw new IOException("Unexpected auth headers");
            }
            Request.Builder builder=new Request.Builder().url(url).header("Cache-Control","no-store");
            if(!auth.isEmpty())builder.header("Authorization",auth);
            if(!idem.isEmpty())builder.header("Idempotency-Key",idem);
            if(!mime.isEmpty())builder.header("Content-Type",mime);
            RequestBody body="GET".equals(method)?null:RequestBody.create(bytes,MediaType.parse(mime));
            Call call=http.newCall(builder.method(method,body).build());
            inFlight.put(id,call);
            call.enqueue(new Callback(){
                @Override public void onFailure(Call c, IOException e) {
                    if(inFlight.remove(requestId,c)) send(reply,activity,error(requestId,"Network request failed"));
                }
                @Override public void onResponse(Call c, Response response) {
                    try(Response r=response) {
                        if(r.isRedirect())throw new IOException("Unexpected redirect");
                        String raw=read(r.body());
                        if("/uploads".equals(path)&&r.code()==201) registerGrant(raw,bytes);
                        if(upload&&r.isSuccessful())grants.remove(url.toString());
                        JSONObject result=new JSONObject().put("id",requestId).put("status",r.code()).put("body",raw);
                        JSONObject h=new JSONObject();
                        for(String key:new String[]{"content-type","x-amzn-requestid","x-amz-request-id"}) {
                            String value=r.header(key); if(value!=null)h.put(key,value);
                        }
                        result.put("headers",h);
                        if(inFlight.remove(requestId,c))send(reply,activity,result);
                    } catch(Exception e) {
                        if(inFlight.remove(requestId,c))send(reply,activity,error(requestId,"Invalid or interrupted server response"));
                    }
                }
            });
        }catch(Exception e) { send(reply,activity,error(id,"Invalid native API request or API not configured")); }
    }

    private String authorizedPath(HttpUrl url,String method)throws IOException {
        if(base==null||!url.host().equals(base.host())||url.port()!=base.port())throw new IOException("Unconfigured host");
        String p=url.encodedPath();
        if(!p.startsWith(prefix+"/"))throw new IOException("Wrong API stage");
        String path=p.substring(prefix.length());
        Pattern allowed=ROUTES.get(method);
        if(allowed==null||!allowed.matcher(path).matches())throw new IOException("Unsupported contract route");
        if(url.query()!=null) {
            if(!"GET".equals(method)||!url.queryParameterNames().equals(java.util.Collections.singleton("zone"))
                ||url.queryParameterValues("zone").size()!=1
                || !(path.equals("/operations")||path.equals("/batches")||path.equals("/services")||path.endsWith("/reviews")))
                throw new IOException("Unexpected query parameter");
        }
        return path;
    }

    private void registerGrant(String raw, byte[] input) {
        try {
            JSONObject result=new JSONObject(raw), request=new JSONObject(new String(input,StandardCharsets.UTF_8));
            HttpUrl url=HttpUrl.parse(result.getString("putUrl"));
            long expiry=Instant.parse(result.getString("expiresAt")).toEpochMilli();
            String mime=request.getString("mime"); int size=request.getInt("sizeBytes");
            if(url!=null&&url.isHttps()&&url.username().isEmpty()&&url.password().isEmpty()&&url.fragment()==null
                &&expiry>System.currentTimeMillis()&&size>0&&size<=MAX_PHOTO
                &&java.util.Arrays.asList("image/jpeg","image/png","image/webp").contains(mime)) {
                grants.put(url.toString(),new Grant(expiry,mime,size));
            }
        } catch(Exception ignored) { /* JS validates the original response. */ }
    }
    private static String read(ResponseBody body)throws IOException {
        if(body==null)return "";
        if(body.contentLength()>MAX_RESPONSE)throw new IOException("Response too large");
        try(InputStream in=body.byteStream(); java.io.ByteArrayOutputStream out=new java.io.ByteArrayOutputStream()) {
            byte[] buf=new byte[8192]; int n;
            while((n=in.read(buf))!=-1){if(out.size()+n>MAX_RESPONSE)throw new IOException("Response too large");out.write(buf,0,n);}
            return new String(out.toByteArray(),StandardCharsets.UTF_8);
        }
    }
    private static JSONObject error(String id,String message) {
        try {return new JSONObject().put("id",id).put("error",message);}
        catch(Exception impossible){return new JSONObject();}
    }
    private static void send(JavaScriptReplyProxy proxy,android.app.Activity a,JSONObject response) {
        a.runOnUiThread(()->{if(!a.isDestroyed())try{proxy.postMessage(response.toString());}catch(RuntimeException ignored){}});
    }
    void close() { for(Call c:inFlight.values())c.cancel();inFlight.clear();grants.clear();http.connectionPool().evictAll(); }
}
