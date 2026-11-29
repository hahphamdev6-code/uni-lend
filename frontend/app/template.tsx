import { ViewTransition, type ReactNode } from "react";

// template.tsx remounts on every navigation, so enter/exit fire here (layouts persist and would not animate).
// Animations are defined in globals.css under "Page transitions".
export default function RootTemplate({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter="page-enter" exit="page-exit" default="none">
      <div className="page-transition-shell flex-1 flex flex-col">{children}</div>
    </ViewTransition>
  );
}
