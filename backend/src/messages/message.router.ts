import { Router } from "express";
import catchAsync from "../../utils/helper/catchAsync.js";
import { validate } from "../../utils/helper/validate.js";
import { authMiddleware } from "../../utils/middleware/auth.middleware.js";
import { messageController } from "./message.controller.js";
import {
  sendMessageSchema,
  getMessagesParamSchema,
  messageIdParamSchema,
} from "./message.schema.js";

export const messageRouter: Router = Router();

messageRouter.use(authMiddleware);

messageRouter.get(
  "/:chatId",
  validate({ params: getMessagesParamSchema }),
  catchAsync(messageController.getMessages)
);

messageRouter.post(
  "/",
  validate({ body: sendMessageSchema }),
  messageController.sendMessage
);

messageRouter.delete(
  "/:id",
  validate({ params: messageIdParamSchema }),
  catchAsync(messageController.deleteMessage)
);

export default messageRouter;
