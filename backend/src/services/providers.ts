export interface Providers {
  signPut(key:string,mime:string,size:number):Promise<string>;
  verifyObject(key:string,mime:string,size:number):Promise<string>;
  readImage?(key:string,version:string):Promise<Uint8Array>;
  signGet(key:string,version:string):Promise<string>;
  driveMinutes(from:[number,number], to:[number,number], at:string):Promise<number>;
}
import { requireState as check } from "../models/model.ts";

export async function awsProviders(bucket:string):Promise<Providers> {
  const [s3,routing,sign]=await Promise.all([
    import("@aws-sdk/client-s3"),import("@aws-sdk/client-geo-routes"),import("@aws-sdk/s3-request-presigner"),
  ]);
  const storage=new s3.S3Client({requestChecksumCalculation:"WHEN_REQUIRED"});
  const routes=new routing.GeoRoutesClient({});
  return {
    async signPut(Key,ContentType,ContentLength) {
      return sign.getSignedUrl(storage,new s3.PutObjectCommand({Bucket:bucket,Key,ContentType,ContentLength}),
        {expiresIn:300,signableHeaders:new Set(["content-type","content-length"])});
    },
    async verifyObject(Key,mime,size) {
      try {
        const row=await storage.send(new s3.HeadObjectCommand({Bucket:bucket,Key}));
        check(row.ContentType===mime && row.ContentLength===size && row.VersionId,
              "Photo upload does not match its request or the bucket is not versioned.",400,"validation_error");
        return row.VersionId;
      } catch(error:any) {
        if (["NotFound","NoSuchKey","Forbidden"].includes(error?.name)) {
          check(false,"Complete the photo upload before submitting.",409);
        }
        throw error;
      }
    },
    async readImage(Key,VersionId) {
      const res=await storage.send(new s3.GetObjectCommand({Bucket:bucket,Key,VersionId}),{abortSignal:AbortSignal.timeout(8000)});
      check(res.Body && (res.ContentLength??Infinity)<=5_000_000,"Invalid evidence image.",400,"invalid_photo");
      const chunks:Uint8Array[]=[];let size=0;
      for await(const chunk of res.Body as AsyncIterable<Uint8Array>){size+=chunk.length;check(size<=5_000_000,"Evidence image too large.",400,"invalid_photo");chunks.push(chunk)}
      return Buffer.concat(chunks);
    },
    async signGet(Key,VersionId) {
      return sign.getSignedUrl(storage,new s3.GetObjectCommand({Bucket:bucket,Key,VersionId}),{expiresIn:300});
    },
    async driveMinutes(Origin,Destination,DepartureTime) {
      const departure=Date.parse(DepartureTime)<=Date.now()?{DepartNow:true}:{DepartureTime};
      const response=await routes.send(new routing.CalculateRoutesCommand({Origin,Destination,...departure,TravelMode:"Car"}));
      const seconds=response.Routes?.[0]?.Summary?.Duration;
      check(typeof seconds==="number" && Number.isFinite(seconds) && seconds>=0,
            "No travel estimate is available.",409);
      return Math.ceil(seconds/60);
    },
  };
}
