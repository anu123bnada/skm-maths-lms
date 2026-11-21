"use client";

import { CircleAlert, CircleCheck, LoaderCircle } from "lucide-react";
import {
  createContext,
  useActionState,
  useContext,
  useId,
  type ComponentProps,
  type ReactNode,
} from "react";
import { useFormStatus } from "react-dom";

import { useAdminTr } from "@/components/admin/locale-context";
import { Button } from "@/components/ui/button";
import { IDLE, type FormState } from "@/lib/admin/form";
import { cn } from "@/lib/utils";

type Action = (state: FormState, formData: FormData) => Promise<FormState>;

const FormContext = createContext<FormState>(IDLE);

/**
 * A form bound to a server action. Field components inside it read the
 * action's result from context to show their own errors and to keep what the
 * user typed when the action fails.
 */
export function ActionForm({
  action,
  children,
  className,
  compact = false,
}: {
  action: Action;
  children: ReactNode;
  className?: string;
  /** Inline forms (toggles, deletes): message shown small, next to the button. */
  compact?: boolean;
}) {
  const [state, formAction] = useActionState(action, IDLE);
  const tr = useAdminTr();

  return (
    <FormContext.Provider value={state}>
      <form
        action={formAction}
        noValidate
        className={cn(
          compact ? "inline-flex flex-wrap items-center gap-2" : "space-y-5",
          className,
        )}
      >
        {state.status !== "idle" && state.message && (
          <p
            role={state.status === "error" ? "alert" : "status"}
            className={cn(
              "flex items-start gap-2 rounded-xl font-medium",
              compact ? "order-last text-xs" : "px-4 py-3 text-sm",
              state.status === "error"
                ? cn("text-destructive", !compact && "bg-destructive/10")
                : cn("text-success", !compact && "bg-success/10"),
            )}
          >
            {state.status === "error" ? (
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            ) : (
              <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
            )}
            {tr(state.message)}
          </p>
        )}
        {children}
      </form>
    </FormContext.Provider>
  );
}

function useField(name: string, fallback: string | undefined) {
  const state = useContext(FormContext);
  const id = useId();
  const error = state.errors?.[name];
  const value =
    state.status === "error" && state.values ? (state.values[name] ?? "") : (fallback ?? "");
  return { id, error, value, errorId: `${id}-error`, hintId: `${id}-hint` };
}

const controlClass =
  "bg-background border-input focus-visible:border-primary w-full rounded-xl border px-3.5 py-2.5 text-[0.9375rem] transition-colors aria-[invalid=true]:border-destructive disabled:opacity-60";

function Label({
  htmlFor,
  children,
  required,
  lang,
}: {
  htmlFor: string;
  children: ReactNode;
  required?: boolean;
  lang?: string;
}) {
  const tr = useAdminTr();
  return (
    <label htmlFor={htmlFor} className="text-sm font-semibold" lang={lang}>
      {typeof children === "string" ? tr(children) : children}
      {required && (
        <span aria-hidden className="text-destructive">
          {" "}
          *
        </span>
      )}
    </label>
  );
}

function Messages({
  error,
  errorId,
  hint,
  hintId,
}: {
  error?: string;
  errorId: string;
  hint?: string;
  hintId: string;
}) {
  const tr = useAdminTr();
  return (
    <>
      {hint && (
        <p id={hintId} className="text-muted-foreground mt-1 text-xs">
          {tr(hint)}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-destructive mt-1 text-sm">
          {tr(error)}
        </p>
      )}
    </>
  );
}

type BaseProps = {
  name: string;
  label: string;
  defaultValue?: string;
  required?: boolean;
  hint?: string;
  className?: string;
  /** Set "si" for Sinhala fields so the browser uses Sinhala typography and input hints. */
  lang?: "si" | "en";
};

export function Field({
  name,
  label,
  defaultValue,
  required,
  hint,
  className,
  lang,
  type = "text",
  ...rest
}: BaseProps &
  Omit<ComponentProps<"input">, "name" | "defaultValue" | "required" | "className" | "lang">) {
  const f = useField(name, defaultValue);
  const tr = useAdminTr();
  if (typeof rest.placeholder === "string") rest.placeholder = tr(rest.placeholder);
  return (
    <div className={className}>
      <Label htmlFor={f.id} required={required}>
        {label}
      </Label>
      <input
        id={f.id}
        name={name}
        type={type}
        lang={lang}
        defaultValue={f.value}
        required={required}
        aria-invalid={f.error ? true : undefined}
        aria-describedby={cn(f.error && f.errorId, hint && f.hintId) || undefined}
        className={cn(controlClass, "mt-1.5")}
        {...rest}
      />
      <Messages error={f.error} errorId={f.errorId} hint={hint} hintId={f.hintId} />
    </div>
  );
}

export function TextArea({
  name,
  label,
  defaultValue,
  required,
  hint,
  className,
  lang,
  rows = 4,
  maxLength,
}: BaseProps & { rows?: number; maxLength?: number }) {
  const f = useField(name, defaultValue);
  return (
    <div className={className}>
      <Label htmlFor={f.id} required={required}>
        {label}
      </Label>
      <textarea
        id={f.id}
        name={name}
        rows={rows}
        lang={lang}
        maxLength={maxLength}
        defaultValue={f.value}
        required={required}
        aria-invalid={f.error ? true : undefined}
        aria-describedby={cn(f.error && f.errorId, hint && f.hintId) || undefined}
        className={cn(controlClass, "mt-1.5 resize-y")}
      />
      <Messages error={f.error} errorId={f.errorId} hint={hint} hintId={f.hintId} />
    </div>
  );
}

export function Select({
  name,
  label,
  defaultValue,
  required,
  hint,
  className,
  options,
  placeholder,
}: BaseProps & {
  options: readonly { value: string; label: string }[];
  /** Adds an empty first option, e.g. "No venue". */
  placeholder?: string;
}) {
  const f = useField(name, defaultValue);
  const tr = useAdminTr();
  return (
    <div className={className}>
      <Label htmlFor={f.id} required={required}>
        {label}
      </Label>
      <select
        id={f.id}
        name={name}
        defaultValue={f.value}
        required={required}
        aria-invalid={f.error ? true : undefined}
        aria-describedby={cn(f.error && f.errorId, hint && f.hintId) || undefined}
        className={cn(controlClass, "mt-1.5")}
      >
        {placeholder !== undefined && <option value="">{tr(placeholder)}</option>}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {tr(option.label)}
          </option>
        ))}
      </select>
      <Messages error={f.error} errorId={f.errorId} hint={hint} hintId={f.hintId} />
    </div>
  );
}

export function Checkbox({
  name,
  label,
  defaultChecked,
  hint,
  className,
}: {
  name: string;
  label: string;
  defaultChecked?: boolean;
  hint?: string;
  className?: string;
}) {
  const state = useContext(FormContext);
  const tr = useAdminTr();
  const id = useId();
  const error = state.errors?.[name];
  const checked =
    state.status === "error" && state.values
      ? state.values[name] === "on"
      : Boolean(defaultChecked);

  return (
    <div className={className}>
      <div className="flex items-start gap-3">
        <input
          id={id}
          name={name}
          type="checkbox"
          defaultChecked={checked}
          aria-invalid={error ? true : undefined}
          aria-describedby={cn(error && `${id}-error`, hint && `${id}-hint`) || undefined}
          className="accent-primary mt-1 size-4 shrink-0"
        />
        <label htmlFor={id} className="text-sm font-medium">
          {tr(label)}
        </label>
      </div>
      {hint && (
        <p id={`${id}-hint`} className="text-muted-foreground mt-1 ml-7 text-xs">
          {tr(hint)}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-destructive mt-1 ml-7 text-sm">
          {tr(error)}
        </p>
      )}
    </div>
  );
}

export function SubmitButton({
  children,
  variant = "default",
  size = "default",
  confirm,
  className,
}: {
  children: ReactNode;
  variant?: ComponentProps<typeof Button>["variant"];
  size?: ComponentProps<typeof Button>["size"];
  /** Ask before submitting (deletes). */
  confirm?: string;
  className?: string;
}) {
  const { pending } = useFormStatus();
  const tr = useAdminTr();
  return (
    <Button
      type="submit"
      variant={variant}
      size={size}
      disabled={pending}
      aria-disabled={pending}
      className={className}
      onClick={(event) => {
        if (confirm && !window.confirm(tr(confirm))) event.preventDefault();
      }}
    >
      {pending && <LoaderCircle className="animate-spin" aria-hidden />}
      {typeof children === "string" ? tr(children) : children}
    </Button>
  );
}
