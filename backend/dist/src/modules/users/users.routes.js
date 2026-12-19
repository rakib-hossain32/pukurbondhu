import { Router } from "express";
import { requireMobileAuth } from "../../common/guards/mobile-auth.guard.js";
import { validateBody } from "../../common/validation/validate.js";
import { usersController } from "./controllers/users.controller.js";
import { UpdateProfileSchema } from "./validations/users.validation.js";
export function createUsersRouter() {
    const router = Router();
    router.get("/me", requireMobileAuth, usersController.getMe);
    router.patch("/me", requireMobileAuth, validateBody(UpdateProfileSchema), usersController.updateMe);
    return router;
}
//# sourceMappingURL=users.routes.js.map