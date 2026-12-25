import { useRequiredFieldScope } from './RequiredControl';

export interface CpuTopologyValue {
  cpuCount: string;
  uniformCores: string;
  perCpu: boolean;
  perCpuCores: string[];
}

export function createCpuTopology(cpuCount: number, coresPerCpu: number): CpuTopologyValue {
  return { cpuCount: String(cpuCount), uniformCores: String(coresPerCpu), perCpu: false, perCpuCores: Array(cpuCount).fill(String(coresPerCpu)) };
}

export function emptyCpuTopology(): CpuTopologyValue {
  return { cpuCount: '', uniformCores: '', perCpu: false, perCpuCores: [] };
}

export function topologyToCores(value: CpuTopologyValue): number[] {
  const count = Number(value.cpuCount);
  if (!Number.isSafeInteger(count) || count < 1 || count > 16) return [];
  return (value.perCpu ? value.perCpuCores.slice(0, count) : Array(count).fill(value.uniformCores)).map((item) => Number(item));
}

export function CpuTopologyInput({ value, onChange, tr, error, maxCores = 4096 }: {
  value: CpuTopologyValue;
  onChange: (value: CpuTopologyValue) => void;
  tr: (key: string, values?: Record<string, string | number>) => string;
  error?: string;
  maxCores?: number;
}) {
  useRequiredFieldScope('.cpu-topology', [], ['input[type="number"]:not(:disabled)']);
  const count = Number(value.cpuCount);
  const validCount = Number.isSafeInteger(count) && count >= 1 && count <= 16;
  const cores = topologyToCores(value);
  const validCores = cores.length > 0 && cores.every((item) => Number.isSafeInteger(item) && item >= 1 && item <= maxCores);
  const started = value.cpuCount !== '' || value.uniformCores !== '' || value.perCpuCores.some((item) => item !== '');
  const localError = started && (!validCount || !validCores) ? tr('CPU数は1〜16、物理コア数は1〜{max}の整数で入力してください。', { max: maxCores }) : '';
  const displayError = error || localError;
  const total = validCount && validCores ? cores.reduce((sum, item) => sum + item, 0) : null;
  function setCount(raw: string) {
    const parsed = Number(raw);
    const nextLength = Number.isSafeInteger(parsed) && parsed >= 1 && parsed <= 16 ? parsed : value.perCpuCores.length;
    const next = value.perCpuCores.slice(0, nextLength);
    while (next.length < nextLength) next.push(value.uniformCores);
    onChange({ ...value, cpuCount: raw, perCpuCores: next });
  }
  function setUniform(raw: string) {
    onChange({ ...value, uniformCores: raw, perCpuCores: value.perCpuCores.map((item) => item === '' || item === value.uniformCores ? raw : item) });
  }
  function setPerCpu(index: number, raw: string) {
    const next = [...value.perCpuCores]; next[index] = raw; onChange({ ...value, perCpuCores: next });
  }
  return <div className="cpu-topology">
    <div className="grid cpu-topology-summary">
      <div className="field"><label>{tr('CPU数')} <span className="requirement-badge requirement-quantity">{tr('数量試算に必須')}</span></label><input type="number" min="1" max="16" step="1" value={value.cpuCount} onChange={(e) => setCount(e.target.value)} aria-invalid={!!displayError} /></div>
      <div className="field"><label>{tr('1 CPUあたりの物理コア数')} <span className="requirement-badge requirement-quantity">{tr('数量試算に必須')}</span></label><input type="number" min="1" max={maxCores} step="1" value={value.uniformCores} onChange={(e) => setUniform(e.target.value)} disabled={value.perCpu} aria-invalid={!!displayError} /></div>
    </div>
    <label className="check-row cpu-mode"><input type="checkbox" checked={value.perCpu} onChange={(e) => onChange({ ...value, perCpu: e.target.checked })} />{tr('CPUごとに異なるコア数を指定する')}</label>
    {value.perCpu && validCount && <div className="cpu-per-list">{Array.from({ length: count }, (_, index) => <div className="field" key={index}><label>{tr('CPU {number} の物理コア数', { number: index + 1 })} <span className="requirement-badge requirement-quantity">{tr('数量試算に必須')}</span></label><input type="number" min="1" max={maxCores} step="1" value={value.perCpuCores[index] ?? ''} onChange={(e) => setPerCpu(index, e.target.value)} aria-invalid={!!displayError} /></div>)}</div>}
    <div className="cpu-total"><span>{tr('総物理コア数')}</span><strong>{total === null ? tr('未算定') : total}</strong><small>{tr('CPU数またはコア数を変更すると、直前の試算は要再計算になります。')}</small></div>
    {displayError && <p className="field-error" role="alert">{displayError}</p>}
  </div>;
}
