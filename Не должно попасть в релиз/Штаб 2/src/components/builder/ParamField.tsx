import {
  Button,
  Checkbox,
  Form,
  Input,
  Select,
  Tooltip,
} from "antd";
import { DeleteOutlined, PlusOutlined } from "@ant-design/icons";
import type { ParamDef } from "../../../shared/api";
import type { CharacterOption } from "../../domain/catalog";
import type {
  DictPointRow,
  FieldValue,
  FlagValue,
} from "../../domain/builder";
import { InlineText } from "../InlineText";

interface ParamFieldProps {
  param: ParamDef;
  value: FieldValue | undefined;
  error?: string;
  characters: CharacterOption[];
  onChange(value: FieldValue): void;
}

function modeOptions() {
  return [
    { value: "true", label: "True" },
    { value: "false", label: "False" },
    { value: "string", label: "Строка" },
  ];
}

export function ParamField({
  param,
  value,
  error,
  characters,
  onChange,
}: ParamFieldProps) {
  const id = `param-${param.name}`;
  const text = typeof value === "string" ? value : "";

  function flagValue(): FlagValue {
    return typeof value === "object" && value !== null && !Array.isArray(value)
      ? value
      : { kind: "bool", value: true };
  }

  function rows(): DictPointRow[] {
    return Array.isArray(value) ? value : [];
  }

  function renderControl() {
    switch (param.control) {
      case "string":
      case "text_opt":
        return (
          <Input
            id={id}
            value={text}
            allowClear={!param.required}
            onChange={(event) => onChange(event.target.value)}
          />
        );

      case "enum_string":
      case "enum_raw":
      case "transition": {
        return (
          <Select
            id={id}
            style={{ width: "100%" }}
            value={text || undefined}
            allowClear={!param.required}
            showSearch
            optionFilterProp="label"
            placeholder={param.required ? "Выберите значение" : "Не задано"}
            options={(param.options ?? []).map((option) => ({
              value: option,
              label: option,
            }))}
            onChange={(next: string | undefined) => onChange(next ?? "")}
          />
        );
      }

      case "number":
      case "float":
      case "int":
        return (
          <Input
            id={id}
            value={text}
            inputMode="decimal"
            allowClear={!param.required}
            placeholder={param.required ? "Число" : "Не задано"}
            onChange={(event) => onChange(event.target.value)}
          />
        );

      case "spd_number": {
        const isFalse = text.trim().toLowerCase() === "false";
        const numericSample =
          typeof param.sample === "number" ? String(param.sample) : "30";
        return (
          <div className="inline-control">
            <Input
              id={id}
              value={isFalse ? "False" : text}
              disabled={isFalse}
              inputMode="numeric"
              placeholder="Целое число"
              onChange={(event) => onChange(event.target.value)}
            />
            <Checkbox
              checked={isFalse}
              onChange={(event) =>
                onChange(event.target.checked ? "False" : numericSample)
              }
            >
              False
            </Checkbox>
          </div>
        );
      }

      case "flag_value": {
        const flag = flagValue();
        const mode =
          flag.kind === "bool" ? (flag.value ? "true" : "false") : "string";
        return (
          <div className="inline-control">
            <Select
              id={id}
              style={{ width: 132, flex: "0 0 132px" }}
              value={mode}
              options={modeOptions()}
              onChange={(next: string) => {
                if (next === "string") {
                  onChange({
                    kind: "string",
                    value: flag.kind === "string" ? flag.value : "",
                  });
                } else {
                  onChange({ kind: "bool", value: next === "true" });
                }
              }}
            />
            {flag.kind === "string" ? (
              <Input
                value={flag.value}
                aria-label="Строковое значение флага"
                placeholder="Строка"
                onChange={(event) =>
                  onChange({ kind: "string", value: event.target.value })
                }
              />
            ) : null}
          </div>
        );
      }

      case "list_expr":
        return (
          <Input.TextArea
            id={id}
            className="mono-input"
            value={text}
            allowClear={!param.required}
            autoSize={{ minRows: 3, maxRows: 10 }}
            placeholder="Одно выражение на строку"
            onChange={(event) => onChange(event.target.value)}
          />
        );

      case "dict_points": {
        const currentRows = rows();
        const used = new Set(currentRows.map((row) => row.key));
        const canAdd = characters.some((option) => !used.has(option.value));

        function addRow(): void {
          const next = characters.find((option) => !used.has(option.value));
          if (next) onChange([...currentRows, { key: next.value, value: "1" }]);
        }

        function updateRow(index: number, nextRow: DictPointRow): void {
          onChange(
            currentRows.map((row, rowIndex) =>
              rowIndex === index ? nextRow : row,
            ),
          );
        }

        return (
          <div className="dict-rows">
            {currentRows.map((row, index) => {
              const options = characters.filter(
                (option) => !used.has(option.value) || option.value === row.key,
              );
              if (!options.some((option) => option.value === row.key)) {
                options.unshift({ value: row.key, label: row.key });
              }
              return (
                <div className="dict-row" key={index}>
                  <Select
                    id={index === 0 ? id : undefined}
                    value={row.key || undefined}
                    options={options}
                    showSearch
                    optionFilterProp="label"
                    placeholder="Персонаж"
                    aria-label={`Персонаж в строке ${index + 1}`}
                    style={{ flex: 1, minWidth: 0 }}
                    onChange={(next: string) =>
                      updateRow(index, { ...row, key: next })
                    }
                  />
                  <Input
                    className="dict-value"
                    value={row.value}
                    inputMode="decimal"
                    aria-label={`Очки для ${row.key || "персонажа"}`}
                    placeholder="Очки"
                    onChange={(event) =>
                      updateRow(index, { ...row, value: event.target.value })
                    }
                  />
                  <Tooltip title="Удалить строку">
                    <Button
                      type="text"
                      danger
                      icon={<DeleteOutlined />}
                      disabled={currentRows.length <= 1}
                      aria-label={`Удалить строку ${index + 1}`}
                      onClick={() =>
                        onChange(
                          currentRows.filter(
                            (_, rowIndex) => rowIndex !== index,
                          ),
                        )
                      }
                    />
                  </Tooltip>
                </div>
              );
            })}
            <Button
              type="dashed"
              block
              icon={<PlusOutlined />}
              disabled={!canAdd}
              onClick={addRow}
            >
              Добавить персонажа
            </Button>
          </div>
        );
      }

      default:
        return (
          <Input
            id={id}
            value={text}
            onChange={(event) => onChange(event.target.value)}
          />
        );
    }
  }

  return (
    <Form.Item
      className="param-field"
      htmlFor={id}
      label={
        <span className="field-label">
          <code>{param.name}</code>
          <span className="field-type">{param.type_label}</span>
        </span>
      }
      required={param.required}
      validateStatus={error ? "error" : undefined}
      help={error}
      extra={<InlineText text={param.description} />}
    >
      {renderControl()}
    </Form.Item>
  );
}
