import { handleApi } from "../../server/api-router.js";

export default {
  async fetch(request) {
    return handleApi(request);
  },
};
