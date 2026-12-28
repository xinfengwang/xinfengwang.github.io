"""Run the trusted local blog's Python snippets. Do not run on unreviewed content."""
from pathlib import Path
import json
import re
import random

ROOT = Path(__file__).resolve().parents[1]


class ListNode:
    def __init__(self, val=0, next=None):
        self.val, self.next = val, next


class TreeNode:
    def __init__(self, val, left=None, right=None):
        self.val, self.left, self.right = val, left, right


def chain(*values):
    head = None
    for value in reversed(values):
        head = ListNode(value, head)
    return head


def values(head):
    result = []
    while head:
        assert len(result) < 100, "unexpected cycle"
        result.append(head.val)
        head = head.next
    return result


def check():
    if not __debug__:
        raise RuntimeError("Run without -O to enable assertions")
    random.seed(27)
    examples = 0
    for post in (ROOT / "_posts").glob("*.md"):
        for snippet in re.findall(r"^```python\n(.*?)^```", post.read_text("utf8"), re.M | re.S):
            exec(compile(snippet, post.name, "exec"), {})
            examples += 1
    print(f"Passed {examples} article examples")

    groups = json.loads((ROOT / "_data/interviews/coding.json").read_text("utf8"))
    tests = {q["id"]: q["code"] for group in groups for q in group["questions"]}
    checked = set()

    def solution(number, name=None):
        key = f"code-{number}"
        scope = {"ListNode": ListNode, "TreeNode": TreeNode}
        exec(compile(tests[key], key, "exec"), scope)
        checked.add(key)
        if not name:
            name = re.search(r"^(?:class|def) (\w+)", tests[key], re.M)[1]
        return scope[name]

    assert solution(1)([3, 3], 6) == [0, 1]
    assert sorted(map(sorted, solution(49)(["abc", "cba", "x"]))) == [["abc", "cba"], ["x"]]
    assert sorted(map(sorted, solution(49)(["ab", "aab", "ba"]))) == [["aab"], ["ab", "ba"]]
    assert solution(128)([9, 5, 6, 3, 4, 3]) == 4
    assert solution(560)([0, 0, 0], 0) == 6
    assert set(solution(347)([3, 4, 3, 1, 4, 3], 2)) == {3, 4}
    assert solution(56)([[5, 8], [1, 5]]) == [[1, 8]]
    assert solution(54)([[1, 2], [3, 4], [5, 6]]) == [1, 2, 4, 6, 5, 3]
    a = [1, 4, 0, 0]
    solution(88)(a, 2, [2, 3], 2)
    assert a == [1, 2, 3, 4]
    solution(189)(a, 5)
    assert a == [4, 1, 2, 3]
    assert solution(238)([1, 0, 2, 4]) == [0, 8, 0, 0]
    assert solution(238)([0, 0, 3]) == [0, 0, 0]
    assert solution(41)([3, 4, -1, 1]) == 2
    assert solution(41)([1, 1]) == 2
    assert solution(54)([[1, 2, 3]]) == [1, 2, 3]
    assert solution(54)([[1], [2]]) == [1, 2]
    assert solution(3)("abba") == 2
    assert solution(11)([1, 8, 6, 2, 5, 4, 8, 3, 7]) == 49
    assert sorted(solution(15)([-1, 0, 1, 2, -1, -4])) == [[-1, -1, 2], [-1, 0, 1]]
    assert solution(42)([4, 2, 0, 3, 2, 5]) == 9
    a = [0, 1, 0, 2]
    solution(283)(a)
    assert a == [1, 2, 0, 0]
    assert solution(438)("abab", "ab") == [0, 1, 2]
    assert solution(76)("ADOBECODEBANC", "ABC") == "BANC"

    assert solution(76)("ADOBECODEBANC", "AABC") == "ADOBECODEBA"
    assert solution(76)("ABC", "AABC") == ""
    assert values(solution(21)(None, chain(2, 3))) == [2, 3]
    assert values(solution(206)(chain(1, 2))) == [2, 1]
    assert values(solution(21)(chain(1, 3), chain(2, 3))) == [1, 2, 3, 3]
    assert values(solution(19)(chain(1, 2), 2)) == [2]
    cycle = chain(1, 1, 1)
    assert not solution(141)(cycle)
    cycle.next.next.next = cycle.next
    assert solution(141)(cycle) and solution(142)(cycle) is cycle.next
    shared = chain(1, 2)
    assert solution(160)(ListNode(1, shared), ListNode(1, shared)) is shared
    for a in [[1, 2, 1], [1, 2, 2, 1], [1, 2]]:
        head = chain(*a)
        assert solution(234)(head) == (a == a[::-1])
        assert values(head) == a
    first = chain(1, 2, 3)
    second, third = first.next, first.next.next
    swapped = solution(24)(first)
    assert swapped is second and second.next is first and first.next is third
    assert values(swapped) == [2, 1, 3]
    assert values(solution(2)(chain(9, 9), chain(1))) == [0, 0, 1]
    assert values(solution(23)([chain(1, 3), None, chain(1, 2)])) == [1, 1, 2, 3]
    assert solution(20)("([])") and not solution(20)("([)]")
    assert solution(394)("2[a2[b]]") == "abbabb"
    assert solution(739)([70, 70, 80]) == [2, 1, 0]
    stack = solution(155)()
    for value in [3, 1, 1, 4]:
        stack.push(value)
    stack.pop()
    stack.pop()
    assert stack.getMin() == stack.top() == 1
    assert solution(84)([2, 1, 5, 6, 2, 3]) == 10
    cache = solution(146)(2)
    cache.put(1, 10)
    cache.put(2, 20)
    assert cache.get(1) == 10
    cache.put(3, 30)
    assert cache.get(2) == -1

    tree = TreeNode(1, TreeNode(2), TreeNode(3))
    assert solution(102)(tree) == [[1], [2, 3]]
    assert solution(104)(tree) == 2
    assert solution(104)(None) == 0
    assert solution("traversals")(tree, "pre") == [1, 2, 3]
    assert solution("traversals")(tree, "in") == [2, 1, 3]
    assert solution(236)(tree, tree, tree.right) is tree
    assert solution("traversals")(tree, "post") == [2, 3, 1]
    assert solution(112)(tree, 4) and not solution(112)(tree, 1)
    assert solution(236)(tree, tree.left, tree.right) is tree
    assert solution(124)(TreeNode(-3)) == -3 and solution(124)(tree) == 6
    assert solution(200)([list("110"), list("001")]) == 2
    assert solution(200)([["1"] * 2000]) == 1
    assert solution(207)(2, [[1, 0]]) == [0, 1]
    assert not solution(207, "canFinish")(2, [[1, 0], [0, 1]])

    kth, quick, bubble, windows = [solution(n) for n in (215, "quick", "bubble", 239)]
    assert quick([4] * 2000) == [4] * 2000
    assert bubble([2, 1, 3]) == [1, 2, 3]
    for n in range(1, 26):
        a = [random.randint(-4, 4) for _ in range(n)]
        assert quick(a[:]) == bubble(a[:]) == sorted(a)
        for k in range(1, n + 1):
            assert kth(a[:], k) == sorted(a)[-k]
            assert windows(a, k) == [max(a[i:i+k]) for i in range(n-k+1)]
    assert solution(704)([1, 2, 3], 4) == -1
    assert solution(33)([4, 5, 6, 0, 1, 2], 0) == 3
    assert solution(34)([1, 1, 1, 1], 1) == [0, 3]
    assert len(solution(46)([1, 2, 3])) == 6
    assert len(solution(47)([1, 1, 2])) == 3
    assert solution(17)("") == []
    assert len(solution(17)("79")) == 16
    assert solution(93)("0000") == ["0.0.0.0"]
    assert solution(53)([-5, -2, -6]) == -2
    assert solution(300)([3, 3, 4, 1, 5]) == 3
    assert solution(70)(6) == 13
    assert solution(1143)("abcde", "ace") == 3
    assert solution(64)([[1, 3, 1], [1, 5, 1], [4, 2, 1]]) == 7
    assert solution(72)("horse", "ros") == 3
    assert solution(62)(3, 7) == 28
    assert solution(139)("applepenapple", ["apple", "pen"])
    assert solution(5)("cbbd") == "bb" and solution(5)("") == ""
    assert not solution(55)([3, 2, 1, 0, 4])
    assert solution(55)([4, 2, 1, 0, 4])
    assert solution(72)("", "abcd") == 4
    assert solution(121)([7, 1, 5, 3, 6, 4]) == 5
    assert checked == set(tests), set(tests) - checked
    print(f"Passed {len(checked)} interview solutions")


if __name__ == "__main__":
    check()
