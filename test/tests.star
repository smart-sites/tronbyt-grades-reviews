# Offline tests for grades_reviews.star. run_tests.mjs appends this file to a
# copy of the app (with main renamed to app_main and API_BASE pointed at a
# local fake Grades.com API) and renders it once per scenario. A failed check
# calls fail(), which makes `pixlet render` exit non-zero.

A_UUID = "11111111-1111-4111-8111-111111111111"
B_UUID = "22222222-2222-4222-8222-222222222222"

def eq(name, got, want):
    if got != want:
        fail("%s: got %r, want %r" % (name, got, want))

def unit_tests():
    eq("clean", clean("  Great\n\tservice  "), "Great service")
    eq("clean none", clean(None), "")
    eq("clean limit", clean("abcdefghij", 8), "abcde...")
    eq("uuid ok", valid_uuid(A_UUID), True)
    eq("uuid path", valid_uuid("../../x"), False)
    eq("uuid short", valid_uuid("abc"), False)
    eq("uuid type", valid_uuid(12345678), False)
    eq("rating", fmt_rating(4.66), "4.7")
    eq("rating string", fmt_rating("3"), "3.0")
    eq("rating none", fmt_rating(None), "-.-")
    eq("rating junk", fmt_rating("abc"), "-.-")
    eq("count", fmt_count(1234567), "1,234,567")
    eq("count small", fmt_count(12), "12")
    eq("count none", fmt_count(None), "0")
    eq("stars 4.7", star_fills(4.7), ["full", "full", "full", "full", "half"])
    eq("stars 4.8", star_fills(4.8), ["full", "full", "full", "full", "full"])
    eq("stars 2.2", star_fills(2.2), ["full", "full", "empty", "empty", "empty"])
    eq("stars none", star_fills(None), ["empty", "empty", "empty", "empty", "empty"])
    eq("stars high", star_fills(9), ["full", "full", "full", "full", "full"])
    eq("name nick", business_name({"name": "Wrenfield Dental", "location_nickname": "Midtown"}), "Wrenfield Dental (Midtown)")
    eq("name nick dup", business_name({"name": "Oak Midtown", "location_nickname": "midtown"}), "Oak Midtown")
    eq("name missing", business_name({}), "Business")
    companies = [{"uuid": "bad id"}, {"uuid": A_UUID, "name": "A"}, {"uuid": B_UUID, "name": "B"}]
    eq("pick first", pick_company(companies, "")["name"], "A")
    eq("pick wanted", pick_company(companies, B_UUID)["name"], "B")
    eq("pick missing", pick_company(companies, "33333333-3333-4333-8333-333333333333"), None)
    eq("pick empty", pick_company([], ""), None)
    eq("snippet", review_snippet({"rating": 5, "author": "Jane D.", "text": "Great\nservice"}), "5/5 Jane D.: Great service")
    eq("snippet no text", review_snippet({"rating": 2, "author": None, "text": None, "text_notice": "Hidden"}), "2/5 A customer")
    eq("snippet recommends", review_snippet({"rating": None, "recommendation": "positive", "author": "Sam"}), "Recommends Sam")
    eq("reply none", reply_text(0), "")
    eq("reply", reply_text(3), "3 to reply")
    eq("reply fits", reply_text(12, "1,234"), "12 reply")
    eq("reply fits short", reply_text(12, "234"), "12 to reply")
    eq("reply long", reply_text(12, "12,345"), "12 reply")
    s = sample_model()
    eq("sample header", s["header"], "SAMPLE DATA")
    eq("sample snippet", s["snippet"].startswith("SAMPLE "), True)
    eq("sample flag", s["sample"], True)
    eq("status 401", error_for_status(401), "API key not accepted")
    eq("status 500", error_for_status(500), "Grades.com error 500")

def api_tests(scenario, key):
    if scenario == "ok":
        model, err = load_model(key, "", True, True)
        eq("ok err", err, None)
        eq("ok header", model["header"], "Wrenfield Dental (Midtown)")
        eq("ok rating", model["rating"], "4.7")
        eq("ok count", model["count"], "1,234")
        eq("ok reply", model["reply"], "3 to reply")
        eq("ok snippet", model["snippet"], "5/5 Jane D.: Great fast service")
        eq("ok sample", model["sample"], False)
    elif scenario == "pick":
        model, err = load_model(key, B_UUID, True, True)
        eq("pick err", err, None)
        eq("pick header", model["header"], "Oak Plumbing")
        eq("pick rating", model["rating"], "3.0")
        eq("pick reply", model["reply"], "")
        eq("pick label", model["count_label"], "reviews")
        eq("pick snippet", model["snippet"], "No reviews yet")
    elif scenario == "toggles":
        model, err = load_model(key, "", False, False)
        eq("toggles err", err, None)
        eq("toggles reply", model["reply"], "")
        eq("toggles snippet", model["snippet"], "")
    elif scenario == "unknown_business":
        model, err = load_model(key, "33333333-3333-4333-8333-333333333333", True, True)
        eq("unknown model", model, None)
        eq("unknown err", err, "Business not found on this key")
    elif scenario == "empty":
        model, err = load_model(key, "", True, True)
        eq("empty err", err, "No businesses on this key yet")
    elif scenario == "options":
        fields = business_options(key)
        eq("options count", len(fields), 1)
        eq("options none", business_options(""), [])
    elif scenario in ("401", "403", "429", "500", "stats404", "junk"):
        want = {
            "401": "API key not accepted",
            "403": "Key needs companies:read and reviews:read",
            "429": "Busy, will retry soon",
            "500": "Grades.com error 500",
            "stats404": "Business not found",
            "junk": "Unreadable answer",
        }[scenario]
        model, err = load_model(key, "", True, True)
        eq(scenario + " model", model, None)
        eq(scenario + " err", err, want)
    else:
        fail("unknown scenario " + scenario)

def main(config):
    scenario = config.str("scenario", "unit")
    key = config.str("api_key", "")
    if scenario == "unit":
        unit_tests()
    else:
        api_tests(scenario, key)

    # The real entry point must also render without error for this scenario.
    app_main(config)
    print("PASS " + scenario)
    return render.Root(child = render.Text("ok"))
