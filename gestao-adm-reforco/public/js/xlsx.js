/* Gerador mínimo de arquivos .xlsx (Excel) sem bibliotecas externas.
   Um .xlsx é um ZIP de arquivos XML; aqui o ZIP é montado sem compressão. */
(function (raiz) {
  const enc = new TextEncoder();

  const TABELA_CRC = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
      let c = n;
      for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(buf) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < buf.length; i += 1) c = TABELA_CRC[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function zip(arquivos) {
    const agora = new Date();
    const dosData = ((agora.getFullYear() - 1980) << 9) | ((agora.getMonth() + 1) << 5) | agora.getDate();
    const dosHora = (agora.getHours() << 11) | (agora.getMinutes() << 5) | (agora.getSeconds() >> 1);
    const partes = []; const central = []; let deslocamento = 0;
    for (const a of arquivos) {
      const nome = enc.encode(a.nome); const dados = enc.encode(a.conteudo);
      const crc = crc32(dados); const tam = dados.length;
      const local = new Uint8Array(30 + nome.length); const lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(6, 0x0800, true); lv.setUint16(8, 0, true);
      lv.setUint16(10, dosHora, true); lv.setUint16(12, dosData, true); lv.setUint32(14, crc, true);
      lv.setUint32(18, tam, true); lv.setUint32(22, tam, true); lv.setUint16(26, nome.length, true); lv.setUint16(28, 0, true);
      local.set(nome, 30);
      partes.push(local, dados);
      const cen = new Uint8Array(46 + nome.length); const cv = new DataView(cen.buffer);
      cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true); cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true); cv.setUint16(12, dosHora, true); cv.setUint16(14, dosData, true); cv.setUint32(16, crc, true);
      cv.setUint32(20, tam, true); cv.setUint32(24, tam, true); cv.setUint16(28, nome.length, true);
      cv.setUint32(42, deslocamento, true); cen.set(nome, 46);
      central.push(cen);
      deslocamento += local.length + tam;
    }
    const tamCentral = central.reduce((s, c) => s + c.length, 0);
    const fim = new Uint8Array(22); const fv = new DataView(fim.buffer);
    fv.setUint32(0, 0x06054b50, true); fv.setUint16(8, arquivos.length, true); fv.setUint16(10, arquivos.length, true);
    fv.setUint32(12, tamCentral, true); fv.setUint32(16, deslocamento, true);
    const todas = [...partes, ...central, fim];
    const saida = new Uint8Array(todas.reduce((s, p) => s + p.length, 0));
    let pos = 0;
    for (const p of todas) { saida.set(p, pos); pos += p.length; }
    return saida;
  }

  const esc = (v) => String(v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  function letra(i) { let s = ''; for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; }
  const dataBR = (iso) => (/^\d{4}-\d{2}-\d{2}/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : iso);
  const compBR = (c) => (/^\d{4}-\d{2}$/.test(c) ? `${c.slice(5)}/${c.slice(0, 4)}` : c);

  // estilos: 0 normal, 1 cabeçalho, 2 moeda, 3 percentual, 4 total (negrito), 5 total moeda
  const STILOS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="2"><numFmt numFmtId="164" formatCode="&quot;R$&quot;\\ #,##0.00"/><numFmt numFmtId="165" formatCode="0.0&quot;%&quot;"/></numFmts>
<fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1D4ED8"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="6">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="164" fontId="2" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

  /** Monta o arquivo. colunas: [{chave,titulo,tipo}], linhas: [{...}], totais: {chave: valor} */
  function construir({ planilha = 'Relatório', titulo = '', colunas, linhas, totais }) {
    const linhasXml = [];
    let r = 1;
    const txt = (c, l, valor, estilo = 0) => `<c r="${letra(c)}${l}" t="inlineStr" s="${estilo}"><is><t xml:space="preserve">${esc(valor)}</t></is></c>`;
    const num = (c, l, valor, estilo = 0) => `<c r="${letra(c)}${l}" s="${estilo}"><v>${Number(valor)}</v></c>`;

    if (titulo) { linhasXml.push(`<row r="${r}">${txt(0, r, titulo, 4)}</row>`); r += 2; }
    linhasXml.push(`<row r="${r}">${colunas.map((c, i) => txt(i, r, c.titulo, 1)).join('')}</row>`);
    const larguras = colunas.map((c) => c.titulo.length + 2);
    const linhaCabecalho = r; r += 1;

    const celula = (col, i, l, valor, total) => {
      if (valor === null || valor === undefined || valor === '') return '';
      const base = total ? 4 : 0;
      let texto = valor;
      let celulaXml;
      if (col.tipo === 'moeda' && Number.isFinite(Number(valor))) celulaXml = num(i, l, valor, total ? 5 : 2);
      else if (col.tipo === 'percentual' && Number.isFinite(Number(valor))) celulaXml = num(i, l, valor, 3);
      else if (col.tipo === 'numero' && Number.isFinite(Number(valor))) celulaXml = num(i, l, valor, base);
      else {
        texto = col.tipo === 'data' ? dataBR(valor) : col.tipo === 'competencia' ? compBR(valor) : valor;
        celulaXml = txt(i, l, texto, base);
      }
      larguras[i] = Math.max(larguras[i], String(texto).length + 2);
      return celulaXml;
    };

    for (const linha of linhas) {
      linhasXml.push(`<row r="${r}">${colunas.map((c, i) => celula(c, i, r, linha[c.chave], false)).join('')}</row>`);
      r += 1;
    }
    if (totais) {
      const cels = colunas.map((c, i) => (i === 0 ? txt(0, r, 'TOTAL', 4) : celula(c, i, r, totais[c.chave], true))).join('');
      linhasXml.push(`<row r="${r}">${cels}</row>`);
    }

    const colsXml = `<cols>${larguras.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${Math.min(Math.max(w, 10), 50)}" customWidth="1"/>`).join('')}</cols>`;
    const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="${linhaCabecalho}" topLeftCell="A${linhaCabecalho + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>${colsXml}<sheetData>${linhasXml.join('')}</sheetData></worksheet>`;

    const nomePlanilha = esc(String(planilha).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Planilha');
    return zip([
      { nome: '[Content_Types].xml', conteudo: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>` },
      { nome: '_rels/.rels', conteudo: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
      { nome: 'xl/workbook.xml', conteudo: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${nomePlanilha}" sheetId="1" r:id="rId1"/></sheets></workbook>` },
      { nome: 'xl/_rels/workbook.xml.rels', conteudo: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
      { nome: 'xl/styles.xml', conteudo: STILOS },
      { nome: 'xl/worksheets/sheet1.xml', conteudo: sheet },
    ]);
  }

  function baixar(nomeArquivo, opcoes) {
    const bytes = construir(opcoes);
    const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = nomeArquivo;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  const api = { construir, baixar };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.XLSXMini = api;
})(typeof window !== 'undefined' ? window : globalThis);
