import type { Request, Response, NextFunction, RequestHandler } from "express";

export type AsyncController<
  Req extends Request = any,
  Res extends Response = any
> = (
  req: Req,
  res: Res,
  next: NextFunction
) => Promise<unknown> | unknown;

export const catchAsync = <
  Req extends Request = any,
  Res extends Response = any
>(
  fn: AsyncController<Req, Res>
): RequestHandler => {
  return (req, res, next) => {
    Promise.resolve(fn(req as Req, res as Res, next)).catch(next);
  };
};

export default catchAsync;
