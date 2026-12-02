import type { Response, NextFunction } from "express";
import { documentService, DocumentService } from "./document.service.js";
import { sendSuccess, sendNoContent } from "../../utils/helper/apiResponse.js";
import type { AuthenticatedRequest } from "../../utils/helper/apiResponse.js";
import type {
  ListDocumentsQueryDto,
  UpdateDocumentDto,
  DownloadDocumentQueryDto,
} from "./document.dto.js";

export class DocumentController {
  constructor(private readonly service: DocumentService = documentService) {}

  listDocuments = async (
    req: AuthenticatedRequest,
    res: Response,
    _next: NextFunction
  ): Promise<void> => {
    const userId = req.user!.id;
    const query = req.query as unknown as ListDocumentsQueryDto;
    const result = await this.service.listDocuments(userId, query);

    sendSuccess(res, {
      message: "Documents fetched successfully",
      data: result,
    });
  };

  getDocument = async (
    req: AuthenticatedRequest,
    res: Response,
    _next: NextFunction
  ): Promise<void> => {
    const userId = req.user!.id;
    const { id } = req.params as { id: string };
    const document = await this.service.getDocument(userId, id);

    sendSuccess(res, {
      message: "Document fetched successfully",
      data: { document },
    });
  };

  updateDocument = async (
    req: AuthenticatedRequest<UpdateDocumentDto>,
    res: Response,
    _next: NextFunction
  ): Promise<void> => {
    const userId = req.user!.id;
    const { id } = req.params as { id: string };
    const document = await this.service.updateDocument(userId, id, req.body);

    sendSuccess(res, {
      message: "Document updated successfully",
      data: { document },
    });
  };

  deleteDocument = async (
    req: AuthenticatedRequest,
    res: Response,
    _next: NextFunction
  ): Promise<void> => {
    const userId = req.user!.id;
    const { id } = req.params as { id: string };
    await this.service.deleteDocument(userId, id);

    sendNoContent(res);
  };

  getDownloadUrl = async (
    req: AuthenticatedRequest,
    res: Response,
    _next: NextFunction
  ): Promise<void> => {
    const userId = req.user!.id;
    const { id } = req.params as { id: string };
    const query = req.query as unknown as DownloadDocumentQueryDto;
    const result = await this.service.getDownloadUrl(
      userId,
      id,
      query.versionNumber
    );

    sendSuccess(res, {
      message: "Presigned download URL generated successfully",
      data: result,
    });
  };

  reprocessDocument = async (
    req: AuthenticatedRequest<{ versionId?: string }>,
    res: Response,
    _next: NextFunction
  ): Promise<void> => {
    const userId = req.user!.id;
    const { id } = req.params as { id: string };
    await this.service.reprocessDocument(userId, id, req.body?.versionId);

    sendSuccess(res, {
      message: "Document re-processing triggered successfully",
      data: null,
    });
  };
}

export const documentController = new DocumentController();
