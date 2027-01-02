# Solverul planificatorului (etapa 3, info_pack/specs/03-planificatorul.md): OR-Tools CP-SAT, versiune fixată.
# repair.py = optimul reparării (etapa 4, partea C).
# Construit și pornit de src/semester/solver.ts: citește problema de la intrare și scrie orarul la ieșire (JSON).
FROM python:3.13-slim
WORKDIR /planner
COPY requirements.txt .
RUN pip install --no-cache-dir --disable-pip-version-check --root-user-action=ignore -r requirements.txt
COPY planner.py repair.py ./
USER nobody
CMD ["python", "planner.py"]
