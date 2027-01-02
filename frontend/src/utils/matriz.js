// Matriz da FMB/UFBA (currículo 2024), do 1º ao 8º semestre: [código, nome, pré-requisitos].
// Pré-requisitos: grade 2022.2 da UFBA, com os códigos que mudaram em 2024 (histologia e urgência) atualizados.
export const MATRIZ = [
  [
    ["BIOE09", "Biologia Celular e Molecular", ""], ["ICSG51", "Histologia Médica I", ""],
    ["ICSG01", "Anatomia de Sistemas I", ""], ["ICSG02", "Bioquímica Médica I", ""],
    ["GMED0022", "Urgência e Emergência I", ""], ["MEDD79", "Bioética e Ética Médica I", ""],
    ["MEDD80", "Medicina Social e Clínica", ""],
  ],
  [
    ["ICSG03", "Biofísica III", "ICSG02"], ["ICSG52", "Histologia Médica II", "BIOE09 ICSG51"],
    ["ICSG05", "Neuroanatomia Humana", "ICSG51 ICSG01"], ["ICSG06", "Fisiologia Médica Geral I", "BIOE09 ICSG51 ICSG01 ICSG02"],
    ["ICSG07", "Anatomia de Sistemas II", "ICSG01"], ["MEDD81", "Epidemiologia", "MEDD80"],
    ["MEDD82", "Pediatria I", "ICSG51 ICSG01 ICSG02 GMED0022 MEDD79 MEDD80"], ["MEDD83", "Bioética e Ética Médica II", "MEDD79"],
    ["MEDD84", "Formação em Pesquisa I", ""],
  ],
  [
    ["ICSG09", "Bioquímica Médica II", "BIOE09 ICSG02"], ["ICSG10", "Fisiologia dos Órgãos e Sistemas", "ICSG03 ICSG06"],
    ["ICSG11", "Anatomia de Sistemas III", "ICSG05 ICSG07"], ["MEDD85", "Semiologia Médica", "ICSG01 ICSG07"],
    ["MEDD86", "Medicina Social I", "MEDD80"], ["MEDD87", "Bioética e Ética Médica III", "MEDD83"],
  ],
  [
    ["ICSG12", "Parasitologia Humana II", "BIOE09"], ["ICSG13", "Farmacologia I", "ICSG01 ICSG03 ICSG52 ICSG06 ICSG10 MEDD85"],
    ["ICSG14", "Microbiologia V", ""], ["ISCA83", "Política de Saúde I", ""],
    ["MEDD88", "Medicina de Família e Comunidade I", "ICSG06 ICSG11 MEDD85"],
    ["MEDD89", "Imunopatologia", "BIOE09 ICSG52 ICSG06 ICSG10 ICSG11"], ["MEDD90", "Formação em Pesquisa II", "MEDD84"],
  ],
  [
    ["ICSG15", "Farmacologia II", "ICSG06 ICSG10 ICSG13"], ["ICSG16", "Metabolismo Aplicado à Clínica", "ICSG06 ICSG09 ICSG11 MEDD85"],
    ["MEDD91", "Clínica Médica I", "MEDD85 MEDD88"], ["MEDD92", "Técnica Operatória e Cirurgia Experimental", "MEDD85"],
    ["MEDD93", "Diagnóstico por Imagem I", "ICSG01 ICSG03 ICSG10 ICSG11 MEDD85"],
    ["MEDD94", "Patologia Humana I", "ICSG52 ICSG10 ICSG11 ICSG12 ICSG14 MEDD89"],
    ["MEDD95", "Urgência e Emergência II", "GMED0022 MEDD80 MEDD85"], ["MEDD96", "Bioética e Ética Médica IV", "MEDD79 MEDD83 MEDD87"],
    ["MEDD97", "Projeto de Pesquisa I", "MEDD81 MEDD84 MEDD90"],
  ],
  [
    ["MEDD98", "Clínica Médica II", "MEDD85 MEDD88 MEDD91"], ["MEDD99", "Bases da Cirurgia", "ICSG06 ICSG10 MEDD91 MEDD92"],
    ["MEDE01", "Medicina Legal e Perícia Médica", "MEDD91"], ["MEDE02", "Diagnóstico por Imagem II", "MEDD91 MEDD93"],
    ["MEDE03", "Psicopatologia", "ICSG05 MEDD85 MEDD88"],
    ["MEDE04", "Patologia Humana II", "ICSG52 ICSG10 ICSG11 ICSG12 ICSG14 MEDD89 MEDD94"],
    ["MEDE05", "Bioética e Ética Médica V", "MEDD96"], ["MEDE06", "Projeto de Pesquisa II", "MEDD90 MEDD97"],
  ],
  [
    ["MEDE07", "Psiquiatria", "MEDE03"], ["MEDE08", "Cirurgia Torácica e Cardiovascular", "MEDD99"],
    ["MEDE09", "Cirurgia do Aparelho Digestório", "MEDD99"], ["MEDE10", "Pediatria II", "MEDD82 MEDD98"],
    ["MEDE11", "Obstetrícia", "ICSG06 ICSG10 ICSG11 MEDD98"], ["MEDE12", "Otorrinolaringologia", "MEDD92 MEDD98 MEDD99 MEDE04"],
    ["MEDE13", "Patologia Humana III", "ICSG52 ICSG10 ICSG11 ICSG12 ICSG14 MEDD89 MEDE04"],
    ["MEDE14", "Oftalmologia", "MEDD92 MEDD98 MEDD99 MEDE04"], ["MEDE15", "Trabalho de Conclusão de Curso I", "MEDE06"],
  ],
  [
    ["MEDE16", "Clínica Médica III", "MEDD91 MEDD98"], ["MEDE17", "Medicina de Família e Comunidade II", "MEDD88 MEDD98"],
    ["MEDE18", "Ortopedia e Traumatologia", "MEDD92 MEDD98 MEDD99 MEDE13"], ["MEDE19", "Ginecologia", "MEDD98 MEDE05"],
    ["MEDE20", "Urologia", "MEDD98 MEDD99 MEDE08 MEDE09 MEDE13"], ["MEDE21", "Neurologia", "ICSG05 MEDD85 MEDD98"],
    ["MEDE56", "Urgência e Emergência III", "GMED0022 MEDD98 MEDE08 MEDE10"],
    ["MEDE23", "Bioética e Ética Médica VI", "MEDD79 MEDD83 MEDD87 MEDD96 MEDE05"], ["MEDE24", "Trabalho de Conclusão de Curso II", "MEDE15"],
  ],
].map((semestre) => semestre.map(([codigo, nome, pre]) => ({ codigo, nome, pre: pre ? pre.split(" ") : [] })))
