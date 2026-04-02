import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import subscriptionsRouter from "./subscriptions";
import financeRouter from "./finance";
import customersRouter from "./customers";
import dashboardRouter from "./dashboard";
import priceListRouter from "./pricelist";
import productsRouter from "./products";
import employeesRouter from "./employees";
import sellersRouter from "./sellers";
import portalRouter from "./portal";
import trashRouter from "./trash";
import supportRouter from "./support";
import aiRouter from "./ai";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(subscriptionsRouter);
router.use(financeRouter);
router.use(customersRouter);
router.use(dashboardRouter);
router.use(priceListRouter);
router.use(productsRouter);
router.use(employeesRouter);
router.use(sellersRouter);
router.use(portalRouter);
router.use(trashRouter);
router.use(supportRouter);
router.use(aiRouter);

export default router;
