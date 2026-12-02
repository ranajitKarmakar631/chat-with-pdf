import type { Response, NextFunction } from "express";
import { chatService, ChatService } from "./chat.service.js";
import { sendCreated, sendSuccess, sendNoContent } from "../../utils/helper/apiResponse.js";
import type { AuthenticatedRequest } from "../../utils/helper/apiResponse.js";
import type {
  CreateChatDto,
  UpdateChatDto,
  AttachDocumentDto,
} from "./chat.dto.js";

export class ChatController {
  constructor(private readonly service: ChatService = chatService) {}

  createChat = async (
    req: AuthenticatedRequest<CreateChatDto>,
    res: Response,
    _next: NextFunction
  ): Promise<void> => {
    const userId = req.user!.id;
    const chat = await this.service.createChat(userId, req.body);

    sendCreated(res, {
      message: "Chat session created successfully",
      data: { chat },
    });
  };

  listChats = async (
    req: AuthenticatedRequest,
    res: Response,
    _next: NextFunction
  ): Promise<void> => {
    const userId = req.user!.id;
    const chats = await this.service.listChats(userId);

    sendSuccess(res, {
      message: "Chat sessions fetched successfully",
      data: { chats },
    });
  };

  getChat = async (
    req: AuthenticatedRequest<unknown, { id: string }>,
    res: Response,
    _next: NextFunction
  ): Promise<void> => {
    const userId = req.user!.id;
    const chat = await this.service.getChat(userId, req.params.id);

    sendSuccess(res, {
      message: "Chat session fetched successfully",
      data: { chat },
    });
  };

  updateChat = async (
    req: AuthenticatedRequest<UpdateChatDto, { id: string }>,
    res: Response,
    _next: NextFunction
  ): Promise<void> => {
    const userId = req.user!.id;
    const chat = await this.service.updateChat(userId, req.params.id, req.body);

    sendSuccess(res, {
      message: "Chat session updated successfully",
      data: { chat },
    });
  };

  deleteChat = async (
    req: AuthenticatedRequest<unknown, { id: string }>,
    res: Response,
    _next: NextFunction
  ): Promise<void> => {
    const userId = req.user!.id;
    await this.service.deleteChat(userId, req.params.id);

    sendNoContent(res);
  };

  attachDocument = async (
    req: AuthenticatedRequest<AttachDocumentDto, { id: string }>,
    res: Response,
    _next: NextFunction
  ): Promise<void> => {
    const userId = req.user!.id;
    const chat = await this.service.attachDocument(userId, req.params.id, req.body);

    sendSuccess(res, {
      message: "Document attached to chat successfully",
      data: { chat },
    });
  };

  detachDocument = async (
    req: AuthenticatedRequest<unknown, { id: string; documentId: string }>,
    res: Response,
    _next: NextFunction
  ): Promise<void> => {
    const userId = req.user!.id;
    const chat = await this.service.detachDocument(
      userId,
      req.params.id,
      req.params.documentId
    );

    sendSuccess(res, {
      message: "Document detached from chat successfully",
      data: { chat },
    });
  };
}

export const chatController = new ChatController();
