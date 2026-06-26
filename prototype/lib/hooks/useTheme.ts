"use client";

// Wireframe: theme switching disabled — always light.
export type Theme = "light";
const KEY = "notesmd:theme";

export function useTheme() {
  return { theme: "light" as Theme, toggle: () => {}, setTheme: () => {} };
}
