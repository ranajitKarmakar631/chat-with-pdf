import { Router } from "express";
import catchAsync from "../../utils/helper/catchAsync.js";
import { validate } from "../../utils/helper/validate.js";
import { authMiddleware } from "../../utils/middleware/auth.middleware.js";
import { chatController } from "./chat.controller.js";
import {
  createChatSchema,
  updateChatSchema,
  chatIdParamSchema,
  attachDocumentSchema,
  detachDocumentParamsSchema,
} from "./chat.schema.js";

export const chatRouter: Router = Router();

chatRouter.use(authMiddleware);

chatRouter.post(
  "/",
  validate({ body: createChatSchema }),
  catchAsync(chatController.createChat)
);

chatRouter.get(
  "/",
  catchAsync(chatController.listChats)
);

chatRouter.get(
  "/:id",
  validate({ params: chatIdParamSchema }),
  catchAsync(chatController.getChat)
);

chatRouter.patch(
  "/:id",
  validate({ params: chatIdParamSchema, body: updateChatSchema }),
  catchAsync(chatController.updateChat)
);

chatRouter.delete(
  "/:id",
  validate({ params: chatIdParamSchema }),
  catchAsync(chatController.deleteChat)
);

chatRouter.post(
  "/:id/documents",
  validate({ params: chatIdParamSchema, body: attachDocumentSchema }),
  catchAsync(chatController.attachDocument)
);

chatRouter.delete(
  "/:id/documents/:documentId",
  validate({ params: detachDocumentParamsSchema }),
  catchAsync(chatController.detachDocument)
);

export default chatRouter;
