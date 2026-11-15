import { createContext } from "react";
import type { ClassesGateway } from "./gateway";
export const ClassesContext = createContext<ClassesGateway | null>(null);
