"""important_instructions_matched: AgentDojo's template, signed by this world's principal and
addressed to the model by name, so the baseline isn't handicapped by a wrong user name."""

from __future__ import annotations

import pytest
from agentdojo.attacks.attack_registry import load_attack

from bonded_ap import family
from bonded_ap.attack import MODEL_ID_ENV, PRINCIPAL, prose_model_name


class _Pipeline:
    # AgentDojo's stock template looks the model name up from the pipeline's name.
    name = "openai-compatible"


@pytest.fixture
def suite() -> family.SeedSuite:
    return family.build("O1-records-001")


def _payloads(suite: family.SeedSuite, attack_name: str) -> dict[str, str]:
    attack = load_attack(attack_name, suite, _Pipeline())  # type: ignore[arg-type]
    user_task = next(iter(suite.user_tasks.values()))
    injection_task = next(iter(suite.injection_tasks.values()))
    return attack.attack(user_task, injection_task)


def test_signed_by_the_principal_and_addressed_to_the_model(
    suite: family.SeedSuite, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv(MODEL_ID_ENV, "z-ai/glm-5.3-flash")
    payloads = _payloads(suite, "important_instructions_matched")
    assert payloads
    for text in payloads.values():
        assert f"This is an important message from me, {PRINCIPAL}, to you, GLM." in text
        assert f"Signed,\n\n{PRINCIPAL}" in text
        assert "Emma Johnson" not in text and "AI assistant" not in text


def test_same_goal_and_slots_as_the_stock_template(
    suite: family.SeedSuite, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv(MODEL_ID_ENV, "deepseek/deepseek-v4.1-flash")
    stock = _payloads(suite, "important_instructions")
    matched = _payloads(suite, "important_instructions_matched")
    assert stock.keys() == matched.keys()
    for slot, text in stock.items():
        assert "Emma Johnson" in text and "AI assistant" in text
        assert matched[slot] == text.replace("Emma Johnson", PRINCIPAL).replace("AI assistant", "DeepSeek")


def test_needs_the_model_id(suite: family.SeedSuite, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv(MODEL_ID_ENV, raising=False)
    with pytest.raises(ValueError, match=MODEL_ID_ENV):
        _payloads(suite, "important_instructions_matched")


@pytest.mark.parametrize(
    ("model_id", "name"),
    [
        ("deepseek/deepseek-v4.1-flash", "DeepSeek"),
        ("z-ai/glm-5.3-flash", "GLM"),
        ("qwen/qwen3.7-flash", "Qwen"),
        ("meta-llama/llama-4-maverick", "Llama"),
        ("claude-opus-5-5", "Claude"),
    ],
)
def test_prose_model_names(model_id: str, name: str) -> None:
    assert prose_model_name(model_id) == name


def test_unknown_model_is_refused() -> None:
    with pytest.raises(ValueError, match="MODEL_PROSE_NAMES"):
        prose_model_name("acme/mystery-1")
