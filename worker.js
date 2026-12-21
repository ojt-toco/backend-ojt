import { handleAsNodeRequest } from "cloudflare:node";
import { createApp } from "./app-server";

let started = false;

export default {
  async fetch(request) {
    if (!started) {
      createApp().listen(3000);
      started = true;
    }
    return handleAsNodeRequest(3000, request);
  },
};