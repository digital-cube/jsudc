// `card.body_icon` (TCKUMW3YPU), the part both platforms share: an unknown name draws nothing and
// is reported once per name, in development only.

// Module-scoped, so it neither needs nor clashes with Node's types; a bundler replaces
// `process.env.NODE_ENV` as text.
declare const process: { env: { NODE_ENV?: string } };

const isDevelopment = (): boolean => {
  try {
    return process.env.NODE_ENV !== "production";
  } catch {
    // No `process` and no bundler that replaced it: say it, once per name, rather than nothing.
    return true;
  }
};

const warned = new Set<string>();

/**
 * Report that `card.body_icon` names no icon: once per name, in development, and never in a
 * production build. The card draws its body without an icon either way.
 */
export function warnUnknownCardIcon(name: string): void {
  if (warned.has(name) || !isDevelopment()) return;
  warned.add(name);
  console.warn(
    `[jsudc] kanban_options.card.body_icon "${name}" names no icon: neither one the host registered (UdcProvider icons) nor a bundled lucide name. The card draws its body without one.`,
  );
}
