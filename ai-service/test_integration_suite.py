import sys
import io
import json
import httpx
from PIL import Image, ImageDraw, ImageFont
from main import match_catalogue, parse_json_from_llm, extract_structured_medicines, get_api_key, MODEL

def run_tests():
    print("=== Running MediLoop AI OCR & Medicine Selection Integration Tests ===")
    passed = 0
    total = 0

    # Test 1: Health endpoint
    total += 1
    try:
        r = httpx.get("http://127.0.0.1:8002/health", timeout=5.0)
        assert r.status_code == 200, f"Expected 200, got {r.status_code}"
        data = r.json()
        assert data.get("status") == "ok"
        print("[PASS] Test 1: /health endpoint returned 200 OK")
        passed += 1
    except Exception as e:
        print(f"[FAIL] Test 1 failed: {e}")

    # Test 2: Catalogue matching - Genuine match (Amoxicillin 500mg)
    total += 1
    try:
        matched, reason = match_catalogue("Amoxicillin", "500mg")
        assert matched is not None, "Amoxicillin 500mg should match catalogue"
        assert matched["id"] == "m-03"
        assert matched["price"] == 65.0
        assert matched["rxOnly"] is True
        print("[PASS] Test 2: Catalogue matching correctly matched Amoxicillin 500mg (m-03, Rs 65)")
        passed += 1
    except Exception as e:
        print(f"[FAIL] Test 2 failed: {e}")

    # Test 3: Catalogue matching - Formulation without specific strength (ORS Sachet)
    total += 1
    try:
        matched, reason = match_catalogue("ORS", None, raw_text="ORS 2 sachets")
        assert matched is not None, "ORS should match catalogue m-19"
        assert matched["id"] == "m-19"
        assert matched["price"] == 8.0
        assert matched["rxOnly"] is False
        print("[PASS] Test 3: Catalogue matching correctly matched ORS Sachet (m-19, Rs 8, OTC)")
        passed += 1
    except Exception as e:
        print(f"[FAIL] Test 3 failed: {e}")

    # Test 4: Catalogue matching - Strength mismatch (Paracetamol 650mg vs catalogue 500mg)
    total += 1
    try:
        matched, reason = match_catalogue("Paracetamol", "650mg")
        assert matched is None, "Paracetamol 650mg must NOT falsely match Paracetamol 500mg"
        assert "Strength" in reason
        print(f"[PASS] Test 4: Catalogue matching correctly rejected strength mismatch: '{reason}'")
        passed += 1
    except Exception as e:
        print(f"[FAIL] Test 4 failed: {e}")

    # Test 5: Catalogue matching - Unmatched drug (Dextrose 5% IV)
    total += 1
    try:
        matched, reason = match_catalogue("Dextrose", "5%", raw_text="10 5% Dextrose (iv) stat")
        assert matched is None, "Dextrose 5% is hospital/emergency, not in retail catalogue"
        assert reason is not None
        print(f"[PASS] Test 5: Catalogue matching correctly marked Dextrose as unmatched: '{reason}'")
        passed += 1
    except Exception as e:
        print(f"[FAIL] Test 5 failed: {e}")

    # Test 6: Robust JSON parsing from LLM markdown codeblock
    total += 1
    try:
        markdown_sample = "```json\n{\"doctor\": \"Dr. Smith\", \"candidates\": [{\"name\": \"Amox\"}]}\n```"
        parsed = parse_json_from_llm(markdown_sample)
        assert parsed["doctor"] == "Dr. Smith"
        assert len(parsed["candidates"]) == 1
        print("[PASS] Test 6: LLM markdown JSON fence parser handled wrapped output")
        passed += 1
    except Exception as e:
        print(f"[FAIL] Test 6 failed: {e}")

    # Test 7: Live structured extraction with clinical prompt rules
    total += 1
    try:
        api_key = get_api_key()
        assert api_key, "OpenRouter API key is required for live extraction"
        sample_rx = """22/12/22
Name: Vivek S. (19/M)
UHID/IP No. 10193
Rx
c/o giddiness, restlessness
Imp: hypoglycaemia (RBS- 50mg%)
O/E - BP- 110/70
PR- 60bpm
Adv: 10 5% Dextrose (iv) stat.
Adequate fluid intake
ORS 2 sachets."""
        
        async def run_extraction():
            async with httpx.AsyncClient() as client:
                return await extract_structured_medicines(sample_rx, api_key, client)
        
        import asyncio
        doc, rx_date, candidates, err = asyncio.run(run_extraction())
        assert err is None, f"Extraction failed: {err}"
        assert len(candidates) >= 1, f"Expected candidates, got {len(candidates)}"
        names = [c.name.lower() for c in candidates]
        print(f"  Extracted candidates: {[(c.name, c.strength, c.dosageForm, c.matched, c.catalogueProductId) for c in candidates]}")
        # Verify clinical exclusions: no symptoms/diagnoses in candidate list
        for excluded in ["giddiness", "restlessness", "hypoglycaemia", "bp", "pr"]:
            assert not any(excluded in n for n in names), f"Excluded clinical term {excluded} was erroneously extracted!"
        print(f"[PASS] Test 7: Structured extraction succeeded. Found {len(candidates)} candidates; excluded symptoms/vitals.")
        passed += 1
    except Exception as e:
        print(f"[FAIL] Test 7 failed: {e}")

    # Test 8: Live structured extraction on text with NO medicines (only advice & symptoms)
    total += 1
    try:
        no_med_rx = """Patient has fever and sore throat.
O/E: Throat inflamed. Temp: 101 F.
Imp: Viral pharyngitis.
Adv: Drink warm water, gargle with salt water, get adequate bed rest."""
        
        async def run_no_med_extraction():
            async with httpx.AsyncClient() as client:
                return await extract_structured_medicines(no_med_rx, api_key, client)
        
        import asyncio
        doc, rx_date, candidates, err = asyncio.run(run_no_med_extraction())
        assert err is None, f"Extraction failed: {err}"
        assert len(candidates) == 0, f"Expected 0 candidates for non-medicinal advice, got {len(candidates)}"
        print("[PASS] Test 8: Non-medicinal prescription correctly yielded 0 medicine candidates")
        passed += 1
    except Exception as e:
        print(f"[FAIL] Test 8 failed: {e}")

    # Test 9: Live Full POST /ocr endpoint with synthetic prescription image
    total += 1
    try:
        img = Image.new('RGB', (600, 300), color=(255, 255, 255))
        draw = ImageDraw.Draw(img)
        draw.text((20, 20), "Dr. R. Kumar (TN-48213)\nRx\nAmoxicillin 500mg 1-0-1 5 days\nORS 2 sachets", fill=(0, 0, 0))
        buf = io.BytesIO()
        img.save(buf, format='JPEG')
        buf.seek(0)

        r = httpx.post(
            "http://127.0.0.1:8002/ocr",
            files={"file": ("test_rx.jpg", buf.getvalue(), "image/jpeg")},
            headers={"X-OCR-Key": "mediloop-local-test-key-2026"},
            timeout=60.0
        )
        assert r.status_code == 200, f"Expected 200, got {r.status_code}: {r.text}"
        res_json = r.json()
        assert "text" in res_json
        assert "items" in res_json
        assert isinstance(res_json["items"], list)
        assert len(res_json["items"]) > 0, "Expected at least 1 extracted candidate"
        print(f"[PASS] Test 9: Live POST /ocr with image returned 200 OK and {len(res_json['items'])} structured candidates")
        print(f"  Response items: {[(it['name'], it['strength'], it['catalogueProductId'], it['cataloguePrice']) for it in res_json['items']]}")
        passed += 1
    except Exception as e:
        print(f"[FAIL] Test 9 failed: {e}")

    print(f"\nSummary: {passed}/{total} tests passed.")
    if passed == total:
        print("ALL INTEGRATION TESTS PASSED SUCCESSFULLY!")
        return 0
    else:
        print("SOME TESTS FAILED!")
        return 1

if __name__ == "__main__":
    sys.exit(run_tests())
