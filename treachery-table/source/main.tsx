import { createRoot } from "react-dom/client";
import Treachery from "./app/treachery";
import "./app/globals.css";

const mount = document.getElementById("app");
if (!mount) throw new Error("The Treachery Table mount is missing.");
const preview = new URLSearchParams(location.search).get("preview") === "1";
createRoot(mount).render(<Treachery preview={preview} />);
