import { Children, cloneElement, createElement, isValidElement, useLayoutEffect, type ReactElement, type ReactNode } from 'react';

const requiredMarker = /(?:\*|（[^）]*必須[^）]*）|\([^)]*required[^)]*\))\s*$/i;

export function labelIsRequired(label: string) {
  return requiredMarker.test(label);
}

export function withRequiredControl(children: ReactNode, required: boolean, placeholderValues: readonly string[] = [], placeholderLabel?: string): ReactNode {
  if (!required || !isValidElement(children) || typeof children.type !== 'string') return children;
  if (!['input', 'select', 'textarea'].includes(children.type)) return children;

  const control = children as ReactElement<Record<string, unknown>>;
  if (control.props.disabled) return children;

  const nextProps: Record<string, unknown> = { required: true, 'aria-required': true };
  if (children.type === 'select' && placeholderValues.length > 0) {
    const value = String(control.props.value ?? '');
    nextProps['data-required-unselected'] = placeholderValues.includes(value) ? 'true' : undefined;
    const optionChildren = Children.toArray(control.props.children as ReactNode);
    const mappedOptions = optionChildren.map((option) => {
      if (!isValidElement<Record<string, unknown>>(option) || option.type !== 'option' || !placeholderValues.includes(String(option.props.value ?? ''))) return option;
      const currentText = String(option.props.children ?? '');
      const placeholderText = placeholderLabel ?? (/^[\x00-\x7f\s]+$/.test(currentText) ? 'Select' : '選択してください');
      return cloneElement(option, {}, placeholderText);
    });
    if (placeholderValues.includes('') && !optionChildren.some((option) => isValidElement<Record<string, unknown>>(option) && option.type === 'option' && String(option.props.value ?? '') === '')) {
      mappedOptions.unshift(createElement('option', { value: '', key: '__required-placeholder' }, placeholderLabel ?? 'Select'));
    }
    nextProps.children = mappedOptions;
  }
  const type = String(control.props.type ?? 'text');
  if (children.type === 'input' && ['text', 'search', 'url', 'email', 'tel', 'password'].includes(type) && control.props.pattern === undefined) {
    nextProps.pattern = '.*\\S.*';
  }
  if (children.type === 'textarea') {
    const originalOnInput = control.props.onInput as ((event: { currentTarget: HTMLTextAreaElement }) => void) | undefined;
    nextProps.onInput = (event: { currentTarget: HTMLTextAreaElement }) => {
      event.currentTarget.setCustomValidity(event.currentTarget.value.trim() ? '' : 'Required');
      originalOnInput?.(event);
    };
  }
  return cloneElement(control, nextProps);
}

export function findFieldByLabels(root: any, labels: string[]) {
  if (!root) return null;
  return (Array.from(root.querySelectorAll('.field, .aws-field')) as any[]).find((field) => {
    const label = field.querySelector(':scope > label, :scope > span') as any;
    const text = (label?.textContent ?? '').replace(/\s*\*\s*$/, '').trim();
    return labels.includes(text);
  }) ?? null;
}

export function syncDomRequired(field: any, required: boolean) {
  if (!field) return;
  const control = field.querySelector(':scope > input, :scope > select, :scope > textarea') as any;
  const label = (field.querySelector(':scope > label, :scope > span') ?? (field.tagName === 'LABEL' ? field : null)) as any;
  if (!control || !label) return;
  const active = required && !control.disabled;
  control.toggleAttribute('required', active);
  if (active) control.setAttribute('aria-required', 'true'); else control.removeAttribute('aria-required');
  field.classList.toggle('required-field', active);
  if (active && !labelIsRequired(label.textContent ?? '')) {
    if (label === field) label.insertAdjacentText('beforeend', ' *');
    else label.textContent = `${label.textContent ?? ''} *`;
    label.dataset.requiredMarkerAdded = 'true';
  } else if (!active && label.dataset.requiredMarkerAdded === 'true') {
    label.lastChild?.remove();
    delete label.dataset.requiredMarkerAdded;
  }
}

export function useRequiredFieldScope(rootSelector: string, labels: string[] = [], controlSelectors: string[] = []) {
  useLayoutEffect(() => {
    for (const root of Array.from(document.querySelectorAll(rootSelector)) as any[]) {
      for (const field of Array.from(root.querySelectorAll('.field, .aws-field')) as any[]) {
        const label = field.querySelector(':scope > label, :scope > span') as any;
        const text = (label?.textContent ?? '').replace(/\s*\*\s*$/, '').trim();
        const declaredRequired = field.getAttribute('data-required') === 'true';
        syncDomRequired(field, declaredRequired || labelIsRequired(label?.textContent ?? '') || labels.includes(text));
      }
      for (const selector of controlSelectors) {
        for (const control of Array.from(root.querySelectorAll(selector)) as any[]) {
          syncDomRequired(control.closest('label, .field, .aws-field'), true);
        }
      }
    }
  });
}

