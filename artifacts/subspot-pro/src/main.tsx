import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import { applyCachedSystemTheme } from "./lib/theme";
import { initPwa } from "./lib/pwa";

applyCachedSystemTheme();
initPwa();

createRoot(document.getElementById("root")!).render(<App />);
