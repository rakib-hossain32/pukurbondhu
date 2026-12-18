import type { NextFunction, Request, Response } from "express";
import { UnauthorizedError } from "../../../common/errors/app-error.js";
import { getUuidParam } from "../../../common/validation/params.js";
import {
  farmMembersService,
  type FarmMembersService,
} from "../services/farm-members.service.js";
import type {
  InviteMemberInput,
  UpdatePondScopeInput,
} from "../validations/farm-members.validation.js";

export class FarmMembersController {
  constructor(
    private readonly service: FarmMembersService = farmMembersService
  ) {}

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const members = await this.service.listMembers(getUuidParam(req, "farmId"));
      res.status(200).json({ members, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  invite = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.mobileUser) {
        throw new UnauthorizedError();
      }
      const member = await this.service.inviteMember(
        getUuidParam(req, "farmId"),
        req.mobileUser,
        req.body as InviteMemberInput,
        req.requestId
      );
      res.status(201).json({ member, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };

  updatePonds = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const scopes = await this.service.updateMemberPondScopes(
        getUuidParam(req, "farmId"),
        getUuidParam(req, "memberId"),
        req.body as UpdatePondScopeInput
      );
      res.status(200).json({ scopes, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  };
}

export const farmMembersController = new FarmMembersController();
