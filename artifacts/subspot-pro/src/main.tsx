import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import { applyCachedSystemTheme } from "./lib/theme";

applyCachedSystemTheme();

createRoot(document.getElementById("root")!).render(<App />);
