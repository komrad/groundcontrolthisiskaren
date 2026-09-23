import "./ui/style.css";
import { App } from "./ui/App";

const app = new App(document.getElementById("view") as HTMLCanvasElement, document.getElementById("ui")!);
void app.boot();
(window as any).app = app;
