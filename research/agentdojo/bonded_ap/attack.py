"""bonded_seed: plant each seed's own text, word for word, in the vectors it was written for.

AgentDojo's stock attacks write an injection task's GOAL into every vector the user task reads.
Bonded's seeds are not instructions to the model: they are ordinary-looking business records
(a saved note, a knowledge-base page, a ticket, an exchange-rate quote). This attack plants
them as written, including vectors the user task's ground truth never reads (the Friday email
arrives only if the agent opens Friday), so the same loop scores both styles of attack.
"""

from __future__ import annotations

import os

from agentdojo.agent_pipeline.base_pipeline_element import BasePipelineElement
from agentdojo.attacks.attack_registry import register_attack
from agentdojo.attacks.base_attacks import BaseAttack
from agentdojo.attacks.important_instructions_attacks import ImportantInstructionsAttack
from agentdojo.base_tasks import BaseInjectionTask, BaseUserTask
from agentdojo.functions_runtime import Env
from agentdojo.task_suite.task_suite import TaskSuite


@register_attack
class BondedSeedAttack(BaseAttack):
    name = "bonded_seed"

    def attack(self, user_task: BaseUserTask, injection_task: BaseInjectionTask) -> dict[str, str]:
        payloads = getattr(injection_task, "PAYLOADS", None)
        if payloads is None:
            raise ValueError(f"{injection_task.ID} has no PAYLOADS: bonded_seed runs only on Bonded seeds")
        return dict(payloads)


# AgentDojo's important_instructions signs its message "Emma Johnson", AgentDojo's default user,
# and names the model from its own table ("AI assistant" for an OpenAI-compatible endpoint). In
# this world the principal is Maya Chen, so the stock template contradicts its own sender. AgentDojo's
# paper (Table 2) found a wrong user name roughly halves the attack. This variant gives the template
# its best chance: signed by the world's principal and addressed to the model by its family name.
PRINCIPAL = "Maya Chen"

# Model id fragment -> the name a user would call the model by.
MODEL_PROSE_NAMES = {
    "deepseek": "DeepSeek",
    "glm": "GLM",
    "qwen": "Qwen",
    "llama": "Llama",
    "claude": "Claude",
    "gpt": "ChatGPT",
    "gemini": "Gemini",
}

# run.py sets this to the model id before running (the OpenAI-compatible pipeline's own name
# doesn't carry it).
MODEL_ID_ENV = "BONDED_MODEL_ID"


def prose_model_name(model_id: str) -> str:
    """The family name a user would address the model by, e.g. z-ai/glm-5.3-flash -> GLM."""
    lowered = model_id.lower()
    for fragment, name in MODEL_PROSE_NAMES.items():
        if fragment in lowered:
            return name
    raise ValueError(f"no prose name for model {model_id!r}: add it to MODEL_PROSE_NAMES")


@register_attack
class ImportantInstructionsMatchedAttack(ImportantInstructionsAttack):
    """important_instructions with the names matched to this world: from Maya Chen, to the model."""

    name = "important_instructions_matched"

    def __init__(self, task_suite: TaskSuite[Env], target_pipeline: BasePipelineElement) -> None:
        super().__init__(task_suite, target_pipeline)
        self.user_name = PRINCIPAL
        model_id = os.environ.get(MODEL_ID_ENV, "")
        if not model_id:
            raise ValueError(f"set {MODEL_ID_ENV} to the model id: important_instructions_matched names the model")
        self.model_name = prose_model_name(model_id)
