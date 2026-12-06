// Supplement specific snapshot citations, not every future record for a dimension.
const qDay = 'https://quantumunzipped.com/q-day';
const sources = {
  hardware: {
    citation: qDay, date: '2023-12', publisher: 'Quantum Unzipped',
    url: 'https://www.ibm.com/quantum/blog/quantum-roadmap-2033',
  },
  logical: {
    citation: qDay, date: '2025-11', publisher: 'Quantum Unzipped',
    url: 'https://www.quantinuum.com/press-releases/quantinuum-announces-commercial-launch-of-new-helios-quantum-computer-that-offers-unprecedented-accuracy-to-enable-generative-quantum-ai-genqai',
  },
  error: {
    citation: 'https://forklog.com/en/quantinuum-demonstrates-fault-tolerant-quantum-computing-with-nvidia-gpus/', date: '2026-10', publisher: 'ForkLog',
    url: 'https://www.quantinuum.com/blog/quantinuum-closes-in-on-one-million-error-free-operations',
  },
};

const labels = {
  en: { secondary: 'Third-party coverage', hardware: 'IBM announcement: Condor’s 1,121 superconducting qubits', logical: 'Quantinuum launch: 48 error-corrected logical qubits on Helios', error: 'Quantinuum experiment: 99.9995% logical memory fidelity per correction cycle, not per computational gate' },
  es: { secondary: 'Fuente externa', hardware: 'Anuncio de IBM: los 1.121 cúbits superconductores de Condor', logical: 'Lanzamiento de Quantinuum: 48 cúbits lógicos con corrección de errores en Helios', error: 'Experimento de Quantinuum: fidelidad de memoria lógica del 99,9995 % por ciclo de corrección, no por puerta de cómputo' },
  ja: { secondary: '第三者による解説', hardware: 'IBMの発表：Condorの超伝導量子ビット1,121個', logical: 'Quantinuumの発表：Heliosで誤り訂正を施した論理量子ビット48個', error: 'Quantinuumの実験：論理メモリの忠実度99.9995%は誤り訂正サイクルあたりの値で、計算ゲートあたりの値ではない' },
  ko: { secondary: '외부 출처', hardware: 'IBM 발표: Condor의 초전도 큐비트 1,121개', logical: 'Quantinuum 출시 발표: Helios의 오류 정정 논리 큐비트 48개', error: 'Quantinuum 실험: 논리 메모리 충실도 99.9995%는 연산 게이트당 수치가 아니라 오류 정정 주기당 수치' },
  ru: { secondary: 'Сторонний источник', hardware: 'Сообщение IBM: 1 121 сверхпроводящий кубит в процессоре Condor', logical: 'Анонс Quantinuum: 48 логических кубитов с коррекцией ошибок на Helios', error: 'Эксперимент Quantinuum: точность логической памяти 99,9995 % за цикл коррекции, а не за вычислительный вентиль' },
  'zh-Hans': { secondary: '第三方报道', hardware: 'IBM 公告：Condor 的 1,121 个超导量子比特', logical: 'Quantinuum 发布公告：Helios 演示了 48 个经纠错的逻辑量子比特', error: 'Quantinuum 实验：99.9995% 是每个纠错周期的逻辑存储保真度，不是计算门保真度' },
  'zh-Hant': { secondary: '第三方報導', hardware: 'IBM 公告：Condor 的 1,121 個超導量子位元', logical: 'Quantinuum 發布公告：Helios 展示了 48 個經糾錯的邏輯量子位元', error: 'Quantinuum 實驗：99.9995% 是每個糾錯週期的邏輯記憶保真度，不是計算閘保真度' },
};

export function sourceLinks(key, citation, lang) {
  const record = sources[key];
  if (!record || record.citation !== citation.url || record.date !== citation.date) return [citation];
  return [
    { url: record.url, label: labels[lang][key] },
    { url: citation.url, label: `${labels[lang].secondary} · ${record.publisher}` },
  ];
}
