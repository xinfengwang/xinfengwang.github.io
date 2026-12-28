"""Rebuild the article's read-only example from the downloadable RAG lab."""
import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "_data" / "retrieval_demo.json"
sys.path.insert(0, str(ROOT / "assets" / "examples" / "rag"))
import rag_lab as lab

# Short labels aid navigation. Ranking always uses the original English query.
LABELS = {
    "return_and_refund": "在哪里领退货标签？退款退到哪里？",
    "return_exception": "退货期限是几天？定制品能退吗？",
    "damaged": "报损期限和照片要求是什么？",
    "intercept_limit": "申请拦截后能保证成功吗？",
    "intercept": "交给承运商后还能拦截吗？",
    "cancel_warehouse": "仓库尚未放行，能取消订单吗？",
    "eu_return": "欧盟买家交运后如何退货？",
    "refund_201": "遇到 REF-201 怎么处理？",
    "refund_210": "遇到 REF-210 重复请求怎么办？",
    "refund_days": "银行卡退款多久可见？",
    "ops_queue": "扫描延迟交给谁处理？（内部）",
    "no_access": "扫描延迟交给谁处理？（公开）",
    "no_version": "交运后两小时内还能自动取消吗？",
    "no_evidence": "在国外丢了礼品卡，多久内能补办？",
}
METHODS = {"section": "按章节切片", "fixed": "固定长度", "overlap": "重叠窗口"}
LIMITS = (1, 2, 3)


def build():
    docs, questions = lab.load_data()
    by_id = {q["id"]: q for q in questions}
    if LABELS.keys() != by_id.keys():
        raise ValueError("Update Chinese question labels after changing eval.json")
    samples = []
    fragments = {}
    methods = []
    for key, label in LABELS.items():
        q = by_id[key]
        samples.append({"id": key, "label": label, "query": q["query"],
                        "gold": [e["needle"] for e in q["evidence"]]})

    for method, label in METHODS.items():
        chunks = lab.all_chunks(docs, method, 18, 6)

        def ranker(allowed):
            return lab.make_sparse_ranker(allowed, "tfidf")

        summary = []
        for k in LIMITS:
            metrics = lab.evaluate(docs, questions, chunks, ranker, k)
            summary.append({"k": k, "recall": metrics["evidence_recall"],
                            "complete": metrics["complete_queries"], "mrr": metrics["mrr"]})
        rankings = {}
        for q in questions:
            spans = lab.resolve_evidence(q, docs)
            allowed = [part for part in chunks if lab.visible(docs[part.doc], q)]
            ranked = ranker(allowed)(q["query"])[:max(LIMITS)]
            rows = []
            for part, score in ranked:
                ref = f"{part.doc}[{part.start}:{part.end}]"
                fragments[ref] = lab.normalize(part.text)
                matches = [i for i, span in enumerate(spans) if lab.covers(part, span)]
                rows.append({"ref": ref, "score": round(score, 4), "hits": matches})
            rankings[q["id"]] = rows
        methods.append({"id": method, "label": label, "summary": summary, "rankings": rankings})
    return {"questions": samples, "methods": methods, "fragments": fragments}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Check the saved data without writing")
    args = parser.parse_args()
    dataset = build()
    if args.check:
        if json.loads(OUTPUT.read_text(encoding="utf-8")) != dataset:
            sys.exit("Retrieval data is stale. Run python -B scripts/build_retrieval_demo.py")
    else:
        OUTPUT.write_text(json.dumps(dataset, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Verified {len(LABELS)} queries, {len(METHODS)} strategies and {len(LIMITS)} cutoffs.")
