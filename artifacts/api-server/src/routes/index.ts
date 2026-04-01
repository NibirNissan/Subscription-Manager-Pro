import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import subscriptionsRouter from "./subscriptions";
import financeRouter from "./finance";
import customersRouter from "./customers";
import dashboardRouter from "./dashboard";
import priceListRouter from "./pricelist";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(subscriptionsRouter);
router.use(financeRouter);
router.use(customersRouter);
router.use(dashboardRouter);
router.use(priceListRouter);

export default router;
