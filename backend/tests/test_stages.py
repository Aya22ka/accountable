from app.stages import FUNNEL_STAGES, OPEN_STAGES, STAGES, USUAL_PROBABILITY, further, is_open


def test_six_stages_in_order():
    assert STAGES == ("new", "qualified", "proposal", "negotiation", "won", "lost")


def test_usual_probabilities():
    assert USUAL_PROBABILITY == {
        "new": 10,
        "qualified": 25,
        "proposal": 50,
        "negotiation": 75,
        "won": 100,
        "lost": 0,
    }


def test_open_stages():
    assert OPEN_STAGES == ("new", "qualified", "proposal", "negotiation")
    assert [s for s in STAGES if is_open(s)] == list(OPEN_STAGES)
    assert not is_open("won") and not is_open("lost")


def test_further_moves_forward_only_and_lost_never_counts():
    assert FUNNEL_STAGES[-1] == "won"
    assert further("new", "proposal") == "proposal"
    assert further("proposal", "qualified") == "proposal"
    assert further("negotiation", "lost") == "negotiation"
    assert further("negotiation", "won") == "won"
    assert further("won", "new") == "won"
