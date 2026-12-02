/* global Deno */
import { createEmailHandler } from "./worker.ts";

Deno.serve(createEmailHandler((key) => Deno.env.get(key)));
