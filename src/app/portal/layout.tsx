import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { default: "Halden Supply portal", template: "%s · Halden Supply portal" },
  robots: { index: false, follow: false },
};

export default function PortalLayout({ children }: LayoutProps<"/portal">) {
  return children;
}
