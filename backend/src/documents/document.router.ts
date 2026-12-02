import { Router } from "express";
import catchAsync from "../../utils/helper/catchAsync.js";
import { validate } from "../../utils/helper/validate.js";
import { authMiddleware } from "../../utils/middleware/auth.middleware.js";
import { documentController } from "./document.controller.js";
import {
  listDocumentsQuerySchema,
  documentIdParamSchema,
  updateDocumentSchema,
  downloadDocumentQuerySchema,
} from "./document.schema.js";

export const documentRouter: Router = Router();

documentRouter.use(authMiddleware);

documentRouter.get(
  "/",
  validate({ query: listDocumentsQuerySchema }),
  catchAsync(documentController.listDocuments)
);

documentRouter.get(
  "/:id",
  validate({ params: documentIdParamSchema }),
  catchAsync(documentController.getDocument)
);

documentRouter.patch(
  "/:id",
  validate({ params: documentIdParamSchema, body: updateDocumentSchema }),
  catchAsync(documentController.updateDocument)
);

documentRouter.delete(
  "/:id",
  validate({ params: documentIdParamSchema }),
  catchAsync(documentController.deleteDocument)
);

documentRouter.get(
  "/:id/download",
  validate({ params: documentIdParamSchema, query: downloadDocumentQuerySchema }),
  catchAsync(documentController.getDownloadUrl)
);

documentRouter.post(
  "/:id/reprocess",
  validate({ params: documentIdParamSchema }),
  catchAsync(documentController.reprocessDocument)
);

export default documentRouter;
