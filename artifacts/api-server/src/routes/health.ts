import { Router, type IRouter } from "express";

const router: IRouter = Router();

router.get("/healthz", (_req, res) => {
  res.set("Cache-Control", "no-store");
  res.json({ status: "ok" });
});

export default router;
