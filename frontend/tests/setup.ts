import "@testing-library/jest-dom/vitest";
import { cleanup, configure } from "@testing-library/react";
import { afterEach, vi } from "vitest";
if (typeof window !== "undefined") window.scrollTo = vi.fn();
afterEach(cleanup);
// Signed-in screens are lazy-loaded chunks; allow for import time on a busy runner.
configure({ asyncUtilTimeout: 10000 });
