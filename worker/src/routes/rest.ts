import { Hono } from "hono";
import { HonoEnv } from "../types";
import { secretAuth } from "../middleware/auth";
import {
  handleRestGet,
  handleRestPost,
  handleRestUpdate,
  handleRestDelete,
} from "../rest";

export const restRouter = new Hono<HonoEnv>();

// Protect both /rest/* and /api/rest/*
restRouter.use("/rest/*", secretAuth);
restRouter.use("/api/rest/*", secretAuth);

const registerRestRoutes = (prefix: string) => {
  restRouter.get(`${prefix}/:table/:id?`, async (c) => {
    const table = c.req.param("table");
    const id = c.req.param("id");
    if (!table) {
      return c.json({ error: "Table name is required" }, 400);
    }
    const url = new URL(c.req.url);
    return handleRestGet(c.env.DB, url, table, id ? decodeURIComponent(id) : undefined);
  });

  restRouter.post(`${prefix}/:table`, async (c) => {
    const table = c.req.param("table");
    if (!table) {
      return c.json({ error: "Table name is required" }, 400);
    }
    const data = await c.req.json().catch(() => null);
    return handleRestPost(c.env.DB, table, data);
  });

  restRouter.put(`${prefix}/:table/:id`, async (c) => {
    const table = c.req.param("table");
    const id = c.req.param("id");
    if (!id) {
      return c.json({ error: "Record ID is required for update" }, 400);
    }
    const data = await c.req.json().catch(() => null);
    return handleRestUpdate(c.env.DB, table, decodeURIComponent(id), data);
  });

  restRouter.patch(`${prefix}/:table/:id`, async (c) => {
    const table = c.req.param("table");
    const id = c.req.param("id");
    if (!id) {
      return c.json({ error: "Record ID is required for update" }, 400);
    }
    const data = await c.req.json().catch(() => null);
    return handleRestUpdate(c.env.DB, table, decodeURIComponent(id), data);
  });

  restRouter.delete(`${prefix}/:table/:id`, async (c) => {
    const table = c.req.param("table");
    const id = c.req.param("id");
    if (!id) {
      return c.json({ error: "Record ID is required for delete" }, 400);
    }
    return handleRestDelete(c.env.DB, table, decodeURIComponent(id));
  });
};

registerRestRoutes("/rest");
registerRestRoutes("/api/rest");
