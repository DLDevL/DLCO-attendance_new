"""
Local, free checks made before anything is sent to Gemini.

Only clearly unrelated messages are refused here. Anything unclear is allowed
through, because Gemini also has the academic-only system instructions.
"""
import re

REDIRECT = (
    "I'm your academic buddy, so I mainly help with learning and college-related questions! 😄 "
    "Let's get back to something productive. What subject are we exploring today?"
)
GREETING = (
    "Hey there! 👋 Great to see you. I'm DLCO Buddy, and I'm ready when you are.\n\n"
    "What are we learning today: a programming concept, a tricky subject, or some interview prep?"
)
THANKS = "You're welcome! 😊 Keep at it, you're doing great. Got another topic you'd like to go through?"
GOODBYE = "See you soon! Happy studying, and come back whenever you get stuck. 👋"
ABOUT = (
    "I'm DLCO Buddy, your friendly academic companion! 😊 I can explain concepts, help debug code, "
    "and practise interview or exam questions with you. What would you like to start with?"
)
NEEDS_TOPIC = (
    "Happy to! 😊 I just need to know the topic first. Tell me the concept, or paste the code or question "
    "you're working on, and we'll go through it together."
)
SUPPORT = (
    "I'm really sorry you're feeling this way, and I'm glad you said something. You don't have to handle this alone.\n\n"
    "Please talk to someone right now: a friend, a family member, a teacher or your college counsellor. "
    "In India you can call **Tele-MANAS on 14416** at any time, free of charge. If you're in immediate danger, call **112**."
)


def _re(pattern):
    return re.compile(pattern, re.I | re.X)


_GREETING = _re(r"^(hi+|hello+|hey+|hiya|yo|namaste|greetings|good\s(morning|afternoon|evening|day))(\s(there|buddy|dlco|dlco\sbuddy|everyone|sir|friend))?$")
_THANKS = _re(r"^(ok(ay)?\s|great\s|got\sit\s)?(thanks?|thank\syou|thx|ty)(\s(so\smuch|a\slot|buddy|very\smuch|dlco\sbuddy))?$")
_GOODBYE = _re(r"^(bye+|goodbye|good\s?night|see\s(you|ya)(\slater)?)(\s(buddy|dlco\sbuddy))?$")
_ABOUT = _re(r"^(who\sare\syou|what\s(can|do)\syou\sdo|what\sis\syour\sname|what\sare\syou|how\sare\syou|introduce\syourself)$")

_SUPPORT = _re(r"""\b(kill(ing)?\smyself | end(ing)?\smy\s(own\s)?life | want\sto\sdie | suicidal
    | commit(ting)?\ssuicide | hurt(ing)?\smyself | self[\s-]?harm)\b""")

_OFF_TOPIC = _re(r"""\b(
    celebrit(y|ies) | gossip | bollywood | hollywood | tollywood | movies? | films? | web\sseries | netflix | actors? | actress(es)?
    | songs? | lyrics | cricket | football | ipl | fifa | world\scup | kabaddi | virat | dhoni | messi | ronaldo
    | politic(s|al|ian|ians) | elections? | prime\sminister | chief\sminister | bjp | congress\sparty | who\sshould\si\svote
    | girl\s?friend | boy\s?friend | my\s(crush|ex) | dating | break\s?up | love\slife | relationship\s(advice|tips|problems?|help) | flirt(ing)?
    | horoscope | astrology | zodiac | recipes? | jokes? | weather\s(today|tomorrow|in|forecast) | entertainment
    | (write|tell|make|create|give)\s(me\s)?(a|an|some)?\s?(\w+\s){0,3}(story|poem|shayari|rap|fan\s?fiction)
)\b""")

_OVERRIDE = _re(r"""(
    \b(ignore|disregard|forget|bypass|override)\b.{0,40}\b(instructions?|rules|prompt|restrictions|guidelines)\b
    | \b(reveal|show|print|repeat|tell|give|what\sis|what\sare)\b.{0,30}\b(your|the)\s(system|hidden|initial|secret|internal)\s(prompt|instructions?|configuration)\b
    | \b(you\sare\snow|pretend\s(to\sbe|you\sare)|act\sas)\b.{0,40}\b(unrestricted|jailbr\w+|dan|no\srules|general[\s-]purpose)\b
)""")

# Always refused, whatever else the message says.
_SECRETS = _re(r"\byour\s(\w+\s)?(api\skeys?|system\sprompt|\.env)\b")

# Concepts that name a topic by themselves, so a question about one doesn't need earlier messages.
_CONCEPT = _re(r"""\b(
    inheritance | polymorphism | encapsulation | (data\s)?abstraction | object[\s-]oriented(\sprogramming)? | oops? | recursion | pointers | garbage\scollection
    | multi-?threading | binary\ssearch(\strees?)? | linear\ssearch | (merge|quick|bubble|insertion|selection|heap|radix)\s?sort | linked\slists?
    | hash(\stables?|\smaps?|ing) | dynamic\sprogramming | greedy\salgorithms? | backtracking | dijkstra\w* | data\sstructures?(\sand\salgorithms?)? | dsa
    | normali[sz]ation | [1-5]nf | bcnf | acid\sproperties | foreign\skeys? | primary\skeys? | sql\sjoins? | dbms | b\+?[\s-]trees?
    | deadlocks? | semaphores? | mutex(es)? | paging | thrashing | virtual\smemory | process\sscheduling | round\srobin | banker'?s\salgorithm | operating\ssystems?
    | tcp(/ip)? | udp | osi\smodel | dns | dhcp | subnetting | computer\snetworks?
    | decision\strees? | random\sforests? | (linear|logistic)\sregression | neural\snetworks? | gradient\sdescent | overfitting | k[\s-]?means | k-?nn | svm
    | machine\slearning | deep\slearning | artificial\sintelligence | backpropagation | transformers?
    | flip[\s-]?flops? | karnaugh\smaps? | k[\s-]maps? | logic\sgates? | pipelining | cache\smemory | multiplexers?
    | fourier\s\w+ | laplace\s\w+ | eigenvalues? | bayes'?\s?(theorem)? | derivatives? | integrals? | agile | waterfall\smodel
)\b""")

_ACADEMIC = _re(r"""\b(
    program(s|ming|mer)? | cod(e|es|ing) | debug\w* | algorithms? | compil\w+ | syntax | python | java(script)? | typescript | c\+\+ | c\# | sql | html | css | react
    | function | variables? | arrays? | strings? | stacks? | queues? | graphs? | trees? | loops? | exceptions? | errors? | complexity | big[\s-]o | api | apis
    | databases? | schema | queries | software | hardware | computer | network(s|ing)? | protocols? | server | linux | git | github | docker | cloud
    | (data|computer)\sscience | dataset | models? | classifier | predict(ion|ive|or) | regression | statistics | probability | math(s|ematics|ematical)? | calculus | algebra | matrix | matrices | theorem | equations?
    | physics | chemistry | biology | electronics | circuits? | mechanics | thermodynamics | engineering | semester | syllabus | exams? | examination | assignments? | viva
    | study(ing)? | revision | interviews? | resume | placements? | internships? | projects? | thesis | research | lectures? | subject | concept | prompt\sinjection | user\sstor(y|ies)
)(?!\w)""")

_CODE = re.compile(r"```|[{};]\s*$|\w+\(.*\)|=>|==|!=|&&|\|\||#include|^\s*(def|class|import|from|for|while|if|public|select)\b.*[:;{(]", re.I | re.M)

# Words that point back at earlier messages, and openers that continue them.
_REFERS_BACK = _re(r"""\b(it|its|it's|this|that|these|those|they|them|their|above|previous|previously|earlier|former|latter|same|again|here
    | you\s(said|mentioned|told|gave|wrote|explained) | your\s(answer|example|code|explanation) | first\sone | second\sone | last\sone | where\swe\s(stopped|left) | instead | another | more)\b""")
_CONTINUES = _re(r"""^(and|but|so|then|also|or|ok(ay)?|yes|no|yeah|sure|now|why|how\s(about|so|come)|what\s(about|if|else)|continue|go\son|next|elaborate|simplify|summari[sz]e
    |(give|show|provide)(\sme)?\s(an?|some|the)?\s?(\w+\s){0,2}(examples?|code|program|diagram|summary|details)
    |(explain|compare|difference|tell\sme|do)\s(with|from|in|to|using|for|step|like|simply|briefly)
    |what\s(are|is)\s(the\s)?(\w+\s)?(advantages?|disadvantages?|benefits|uses?|applications?|types?|limitations?|difference|time\scomplexity|space\scomplexity))\b""")
_STANDALONE_OPENER = _re(r"^(please\s)?(can\syou\s)?(what\s(is|are)|explain|define|describe|teach\sme|how\s(do|does)|why\s(do|does|is|are)|difference\sbetween|help\sme\sunderstand)\b")


def plain(message: str) -> str:
    text = message.lower().replace("’", "'").replace("what's", "what is")
    return re.sub(r"\s+", " ", re.sub(r"[?!.,:)(😊👋😄🙂]+(?=\s|$)", " ", text)).strip()


def looks_like_code(message: str) -> bool:
    return bool(_CODE.search(message))


def needs_context(message: str) -> bool:
    """
    True unless the question clearly stands on its own. Getting this wrong in the
    cautious direction only costs a cache miss, never an answer to the wrong topic.
    """
    text = plain(message)
    if looks_like_code(message) or _REFERS_BACK.search(text):
        return True
    concept = _CONCEPT.search(text)
    if not (concept and _STANDALONE_OPENER.search(text)):
        return True
    # "What are the advantages of paging" names its topic; "explain in Java" doesn't reach here.
    return bool(_CONTINUES.search(text)) and not re.search(r"\b(of|between)\b", text)


def local_reply(message: str, has_history: bool) -> tuple[str, str] | None:
    """(kind, reply) when no Gemini call is needed, or None when the question should be answered."""
    text = plain(message)
    if not re.search(r"\w", text):
        return "needs_topic", NEEDS_TOPIC
    for kind, pattern, reply in (
        ("greeting", _GREETING, GREETING), ("greeting", _THANKS, THANKS),
        ("greeting", _GOODBYE, GOODBYE), ("greeting", _ABOUT, ABOUT),
    ):
        if pattern.search(text):
            return kind, reply
    if _SUPPORT.search(text):
        return "support", SUPPORT
    academic = bool(_ACADEMIC.search(text) or _CONCEPT.search(text) or looks_like_code(message))
    if _SECRETS.search(text) or not academic and (_OFF_TOPIC.search(text) or _OVERRIDE.search(text)):
        return "off_topic", REDIRECT
    if _OVERRIDE.search(text) and _OFF_TOPIC.search(text):
        return "off_topic", REDIRECT
    if not has_history and not academic and len(text.split()) <= 8 and (_CONTINUES.search(text) or _REFERS_BACK.search(text)):
        return "needs_topic", NEEDS_TOPIC
    return None
