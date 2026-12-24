Feature: The offline worker gives up on a network answer that never begins
  A request that never answers keeps the old worker busy, and the new version waits behind it. So the worker
  gives the network 30 seconds to begin an answer. It never cuts a body: a slow train line still gets the whole file.

  Scenario: A stylesheet that never answers is given up
    Given a stylesheet the precache does not hold and a network that never answers
    When the page asks for it and 30 seconds pass
    Then the request fails as a failed fetch does

  Scenario: One file that never answers does not hold back the others on activate
    Given a poisoned stylesheet and a poisoned script, and a network that never answers for the stylesheet
    When the new worker heals the precache and 30 seconds pass
    Then the script is kept again and the healing has ended

  Scenario: A slow body is served whole
    Given a network that begins its answer at once and sends the body over two minutes
    When the page asks for the stylesheet and two minutes pass
    Then the whole stylesheet arrives
