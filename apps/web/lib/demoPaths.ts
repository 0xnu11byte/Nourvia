import type { Role } from "./types";

export const demoPath = (role: Role) => `/demo/${role}/`;

export const isDemoPath = (path: string) =>
  path === "/demo" || path.startsWith("/demo/");