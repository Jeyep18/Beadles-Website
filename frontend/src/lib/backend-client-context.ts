import { createContext } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";

export const BackendClientContext = createContext<SupabaseClient | null>(null);
