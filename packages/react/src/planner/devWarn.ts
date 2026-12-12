// The planner's development warnings.

// Module-scoped, so it neither needs nor clashes with Node's types; a bundler replaces
// `process.env.NODE_ENV` as text.
declare const process: { env: { NODE_ENV?: string } };

/** A development build (no `process` and no bundler that replaced it counts as one). */
export const isPlannerDevelopment = (): boolean => {
  try {
    return process.env.NODE_ENV !== "production";
  } catch {
    return true;
  }
};
