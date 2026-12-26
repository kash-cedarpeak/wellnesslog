import { mount } from "svelte";
import App from "./App.svelte";
import "./style.css";
import "./custom.css";

mount(App, { target: document.querySelector("#app") });
