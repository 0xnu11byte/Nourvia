import "@fontsource-variable/manrope/index.css";
import "@fontsource-variable/dm-sans/index.css";
import "./style.css";
import "./desk.css";
import "./auth.css";
import Mode from "@/components/Mode";
export const metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
  ),
  title: "Nourvia · Food intelligence",
  description: "Predict. Prevent. Redistribute. Recover.",
  icons: { icon: "/192.png" },
  manifest: "/manifest.webmanifest",
  openGraph: { images: ["/social.jpg"] },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Mode>{children}</Mode>
      </body>
    </html>
  );
}
