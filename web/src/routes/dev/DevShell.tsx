import type * as React from "react";
import { NavLink } from "react-router";
import { DEV_TEXT as T } from "@/copy/dev";
import { cn } from "@/lib/utils";

export function DevShell({ title, children }: { title: string; children: React.ReactNode }) {
  const link = ({ isActive }: { isActive: boolean }) =>
    cn(
      "inline-flex min-h-touch items-center rounded-pill px-4 md:min-h-10 text-button-md font-medium",
      isActive ? "bg-ink text-card" : "text-ink-secondary hover:text-ink",
    );
  return (
    <div className="mx-auto max-w-[1440px] px-gutter-mobile py-10 md:px-gutter-desktop">
      <title>{title}</title>
      <nav className="mb-10 inline-flex gap-1 rounded-nav bg-card p-1">
        <NavLink to="/dev/chu" className={link}>
          {T.nav.typography}
        </NavLink>
        <NavLink to="/dev/linh-kien" className={link}>
          {T.nav.components}
        </NavLink>
        <NavLink to="/dev/ban-do" className={link}>
          {T.nav.map}
        </NavLink>
        <NavLink to="/dev/mo-hinh" className={link}>
          {T.nav.model}
        </NavLink>
        <NavLink to="/dev/co-so-n" className={link}>
          {T.nav.campus}
        </NavLink>
        <NavLink to="/dev/dien-thoai" className={link}>
          {T.nav.phone}
        </NavLink>
      </nav>
      {children}
    </div>
  );
}

export function Section({
  title,
  children,
  className,
}: {
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("mb-6 rounded-xl bg-card p-card", className)}>
      <h2 className="mb-6 font-mono text-label-mono uppercase text-ink-tertiary">{title}</h2>
      {children}
    </section>
  );
}
