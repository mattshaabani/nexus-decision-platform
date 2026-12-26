"""Minimal pilot rehearsal. No identifying columns or production feature assumptions."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class FeatureSnapshot(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False, hide_input_in_errors=True)

    income: float = Field(gt=0, le=10_000_000)
    age: float = Field(ge=18, le=100)
    utilisation: float = Field(ge=0, le=1)
    ead: float = Field(gt=0, le=50_000_000)

    @field_validator("*", mode="before")
    @classmethod
    def disallow_boolean(cls, value: object) -> object:
        if isinstance(value, bool):
            raise ValueError("Boolean values are not valid features")
        return value


class DemoRow(FeatureSnapshot):
    schema_version: Literal["demo-v1"]


COLUMNS = tuple(DemoRow.model_fields)
