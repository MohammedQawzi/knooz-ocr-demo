import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "منصة ذكية لقراءة المستندات",
  description: "عرض تفاعلي يوضح قراءة وثائق العامل وتعبئة نموذج الشركة وتجهيز المخرج النهائي.",
  icons: { icon: "./favicon.svg", shortcut: "./favicon.svg" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ar" dir="rtl">
      <body>{children}</body>
    </html>
  );
}
