import { describe, expect, it, vi } from "vitest";
import { ForbiddenError } from "../../../common/errors/app-error.js";
import { TasksService } from "../services/tasks.service.js";
import type { TasksRepository } from "../repositories/tasks.repository.js";

describe("TasksService farm boundary enforcement", () => {
  it("rejects creating a task referencing a pond from another farm", async () => {
    const repo = {
      findPondInFarm: vi.fn().mockResolvedValue(null),
      findMemberInFarm: vi.fn(),
      createTask: vi.fn(),
    } as unknown as TasksRepository;

    const service = new TasksService(repo);
    await expect(
      service.createTask("farm-a", {
        pondId: "pond-from-farm-b",
        titleBn: "পানি পরীক্ষা",
        dueDate: "2026-05-15",
        notesBn: "",
      })
    ).rejects.toThrow(ForbiddenError);
  });
});
