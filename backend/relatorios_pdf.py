"""Relatorios PDF locais do Synapstria, sem alteracoes no banco."""
from datetime import datetime
from io import BytesIO
from xml.sax.saxutils import escape
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, KeepTogether
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from pathlib import Path

FONT = "Helvetica"
BOLD = "Helvetica-Bold"
for caminho in ("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "C:/Windows/Fonts/arial.ttf"):
    if Path(caminho).exists():
        try:
            pdfmetrics.registerFont(TTFont("SynapstriaRegular", caminho))
            FONT = "SynapstriaRegular"
            bold_path = caminho.replace("DejaVuSans.ttf", "DejaVuSans-Bold.ttf").replace("arial.ttf", "arialbd.ttf")
            if Path(bold_path).exists():
                pdfmetrics.registerFont(TTFont("SynapstriaBold", bold_path))
                BOLD = "SynapstriaBold"
            else:
                BOLD = FONT
            break
        except Exception:
            pass

NAVY = colors.HexColor("#103451")
TEAL = colors.HexColor("#078996")
PALE = colors.HexColor("#E9F3F6")


# Prepara textos para apresentação segura no documento PDF.
def txt(valor):
    return escape(str(valor) if valor is not None and str(valor).strip() else "Não informado")


# Formata datas para exibição no relatório.
def data(valor):
    if not valor:
        return "Não informada"
    try:
        return datetime.fromisoformat(str(valor).replace(" ", "T")).strftime("%d/%m/%Y %H:%M")
    except ValueError:
        return str(valor)


# Monta o PDF de acordo com o tipo e o intervalo solicitados.
def gerar_relatorio(tipo, chamados, atendimentos, inicio, fim):
    """Gera PDF em memória com registros previamente filtrados pelo período."""
    titulos = {"chamados": "Relatório de Chamados", "ia": "Relatório de Atendimentos da IA", "geral": "Relatório Geral"}
    formatar_dia = lambda v: datetime.strptime(v, "%Y-%m-%d").strftime("%d/%m/%Y") if v else None
    if inicio and fim:
        periodo = f"{formatar_dia(inicio)} a {formatar_dia(fim)}"
    elif inicio:
        periodo = f"A partir de {formatar_dia(inicio)}"
    elif fim:
        periodo = f"Até {formatar_dia(fim)}"
    else:
        periodo = "Todo o histórico"
    buffer = BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=landscape(A4), rightMargin=15*mm,
                            leftMargin=15*mm, topMargin=18*mm, bottomMargin=18*mm)
    styles = getSampleStyleSheet()
    styles.add(ParagraphStyle(name="STitle", fontName=BOLD, fontSize=17, textColor=NAVY, leading=23, spaceAfter=5))
    styles.add(ParagraphStyle(name="SSub", fontName=FONT, fontSize=9, textColor=NAVY, leading=14, spaceAfter=12))
    styles.add(ParagraphStyle(name="SBody", fontName=FONT, fontSize=8, leading=11))
    styles.add(ParagraphStyle(name="SCell", fontName=FONT, fontSize=7, leading=10, wordWrap="CJK"))
    styles.add(ParagraphStyle(name="SHead", fontName=BOLD, fontSize=7, leading=10, textColor=colors.white))
    story = [Paragraph("SYNAPSTRIA  |  Sistema Inteligente de Suporte Hospitalar", styles["SSub"]),
             Paragraph(titulos[tipo], styles["STitle"]),
             Paragraph("Período: " + periodo, styles["SSub"]),
             Paragraph("Emitido em: " + datetime.now().strftime("%d/%m/%Y às %H:%M") + "  •  Dados de todos os usuários", styles["SSub"])]

    # Constrói uma linha da tabela apresentada no relatório.
    def linha(rotulos, registros, larguras):
        tabela = Table([[Paragraph(txt(c), styles["SHead"]) for c in rotulos]] +
                       [[Paragraph(txt(c), styles["SCell"]) for c in r] for r in registros],
                       colWidths=[x*mm for x in larguras], repeatRows=1, hAlign="LEFT")
        tabela.setStyle(TableStyle([("BACKGROUND",(0,0),(-1,0),NAVY),
            ("ROWBACKGROUNDS",(0,1),(-1,-1),[colors.white,PALE]),
            ("VALIGN",(0,0),(-1,-1),"TOP"), ("BOTTOMPADDING",(0,0),(-1,-1),7),
            ("TOPPADDING",(0,0),(-1,-1),7), ("LINEBELOW",(0,-1),(-1,-1),0.3,colors.lightgrey)]))
        story.append(tabela)

    resolvidos = sum(a.get("resultado") == "Resolvido pela IA" for a in atendimentos)
    encaminhados = sum(a.get("resultado") == "Encaminhado para TI" for a in atendimentos)
    finalizados = resolvidos + encaminhados
    abertos = sum(c.get("status") == "Aberto" for c in chamados)
    andamento = sum(c.get("status") == "Em andamento" for c in chamados)
    concluidos = sum(c.get("status") == "Resolvido" for c in chamados)

    if tipo == "chamados":
        story.append(Paragraph(f"Total: {len(chamados)}  |  Abertos: {abertos}  |  Em andamento: {andamento}  |  Resolvidos: {concluidos}", styles["SSub"]))
        rows = [[f"AA{c['id']:04d}", c.get("colaborador") or "Não identificado", c.get("setor"), c.get("descricao"),
                 c.get("prioridade"), c.get("status"), data(c.get("criado_em"))] for c in chamados]
        linha(["Protocolo", "Colaborador", "Setor", "Descrição", "Prioridade", "Status", "Abertura"], rows or [["Nenhum chamado", "", "", "", "", "", ""]], [23,35,28,78,27,28,28])
    elif tipo == "ia":
        story.append(Paragraph(f"Atendimentos finalizados: {finalizados}  |  Resolvidos pela IA: {resolvidos}  |  Encaminhados à TI: {encaminhados}", styles["SSub"]))
        rows = [[f"IA{a['id']:04d}" if a.get("resultado") == "Resolvido pela IA" else (f"AA{a['chamado_id']:04d}" if a.get("chamado_id") else "—"),
                 a.get("colaborador") or "Não identificado", a.get("setor"), a.get("descricao"), a.get("resultado"),
                 data(a.get("finalizado_em"))] for a in atendimentos if a.get("resultado") in ("Resolvido pela IA", "Encaminhado para TI")]
        linha(["Protocolo", "Colaborador", "Setor", "Problema", "Resultado", "Finalização"], rows or [["Nenhum atendimento", "", "", "", "", ""]], [25,40,32,78,45,27])
    else:
        resumo = [("Chamados cadastrados", len(chamados)), ("Chamados abertos", abertos),
                  ("Chamados em andamento", andamento), ("Chamados resolvidos", concluidos),
                  ("Atendimentos finalizados", finalizados), ("Resolvidos pela IA", resolvidos),
                  ("Encaminhados à TI", encaminhados)]
        linha(["Indicador", "Quantidade"], resumo, [180,67])
        story.append(Spacer(1, 12*mm))
        story.append(Paragraph("Observação: chamados e atendimentos são registros distintos. Chamados antigos ou criados diretamente podem não ter atendimento associado.", styles["SBody"]))

    # Insere informações de rodapé nas páginas do PDF.
    def rodape(canvas, documento):
        canvas.setFont(FONT, 8)
        canvas.setFillColor(NAVY)
        canvas.drawString(15*mm, 10*mm, "Synapstria • Relatório gerado automaticamente")
        canvas.drawRightString(282*mm, 10*mm, f"Página {documento.page}")
        canvas.setStrokeColor(TEAL)
        canvas.line(15*mm, 13*mm, 282*mm, 13*mm)
    doc.build(story, onFirstPage=rodape, onLaterPages=rodape)
    buffer.seek(0)
    return buffer
