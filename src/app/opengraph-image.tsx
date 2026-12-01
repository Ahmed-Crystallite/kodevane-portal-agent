import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const alt = "Portal Agent: the 7 a.m. copy-paste job, done by an agent. A Kodevane demo.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const line = (label: string, value: string) => (
  <div style={{ display: "flex", alignItems: "baseline", fontSize: 24, color: "#1c1a17", marginTop: 14 }}>
    <span style={{ color: "#6b6358" }}>{label}</span>
    <span style={{ flex: 1, borderBottom: "2px dashed #c3b7a3", margin: "0 12px" }} />
    <span>{value}</span>
  </div>
);

export default async function OpengraphImage() {
  const logo = await readFile(join(process.cwd(), "public/logo-kodevane-light.png"));

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", backgroundColor: "#e7dfd0" }}>
        <div style={{ display: "flex", alignItems: "center", height: 86, padding: "0 64px", backgroundColor: "#1c1a17" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`data:image/png;base64,${logo.toString("base64")}`} alt="" width={224} height={40} />
        </div>
        <div style={{ display: "flex", flex: 1, padding: "52px 64px", gap: 56 }}>
          <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
            <div style={{ display: "flex", fontSize: 22, color: "#6b6358", letterSpacing: 2 }}>LIVE DEMO · BROWSER AUTOMATION</div>
            <div style={{ display: "flex", flexDirection: "column", marginTop: 24, fontSize: 78, fontWeight: 700, lineHeight: 1, letterSpacing: -2, color: "#1c1a17" }}>
              <span>The 7 a.m. copy-paste job,</span>
              <span style={{ color: "#d4541f" }}>done by an agent.</span>
            </div>
          </div>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              width: 360,
              alignSelf: "center",
              backgroundColor: "#fbf8f1",
              padding: "28px 30px",
              transform: "rotate(1.5deg)",
              boxShadow: "0 18px 36px -20px rgba(58,42,16,0.5)",
            }}
          >
            <div style={{ display: "flex", fontSize: 18, color: "#6b6358", letterSpacing: 2 }}>JOB TICKET</div>
            <div style={{ display: "flex", fontSize: 38, fontWeight: 700, marginTop: 8, color: "#1c1a17" }}>Copy today&apos;s orders</div>
            {line("From", "portal, no API")}
            {line("To", "Google Sheet")}
            {line("Runs", "daily")}
          </div>
        </div>
      </div>
    ),
    size,
  );
}
