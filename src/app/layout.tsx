import './globals.css';
import type { ReactNode } from 'react';
export const metadata = {
  title: 'VisuaLGVL — LVGL UI Editor',
  description: 'A visual design environment for LVGL 9 interfaces',
};
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
