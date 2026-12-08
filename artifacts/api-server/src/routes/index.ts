import { Router, type IRouter } from "express";
import healthRouter from "./health";
import storageRouter from "./storage";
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
import featureRequestsRouter from "./feature-requests";
import paymentRequestsRouter from "./payment-requests";
import offersRouter from "./offers";
import platformRouter from "./platform";
import settingsRouter from "./settings";
import activityLogsRouter from "./activity-logs";
import inventoryRouter from "./inventory";
import householdCodeRouter from "./household-code";
import customerPaymentsRouter from "./customer-payments";
import customerAccountRouter from "./customer-account";
import botRouter from "./bot";
import shopRouter from "./shop";
import shopAdminRouter from "./shop-admin";
import { requireAuth, requireActivePlan } from "../middlewares/requireAuth";

const router: IRouter = Router();

router.use(healthRouter);
router.use(storageRouter);
router.use(authRouter);
router.use(subscriptionsRouter);

router.use("/finance/partners", requireAuth, requireActivePlan);
router.use(financeRouter);

router.use(customersRouter);
router.use(dashboardRouter);
router.use(priceListRouter);
router.use(productsRouter);

router.use("/employees", requireAuth, requireActivePlan);
router.use(employeesRouter);

router.use(sellersRouter);
router.use(portalRouter);
router.use(trashRouter);
router.use(supportRouter);

router.use("/ai/knowledge-base", requireAuth, requireActivePlan);
router.use(aiRouter);

router.use(featureRequestsRouter);
router.use(paymentRequestsRouter);
router.use(offersRouter);
router.use(platformRouter);
router.use(settingsRouter);
router.use(activityLogsRouter);
router.use(inventoryRouter);
router.use(householdCodeRouter);
router.use(customerPaymentsRouter);
router.use(customerAccountRouter);
router.use(botRouter);

// The Subspot shop (/shop) and its CMS (/shop/admin): own staff accounts.
router.use(shopRouter);
router.use(shopAdminRouter);

export default router;
