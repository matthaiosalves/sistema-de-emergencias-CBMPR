FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt ./
RUN pip install --no-cache-dir -q -r requirements.txt
COPY *.py ./
COPY dbt ./dbt
# O dbt grava artefatos na pasta do projeto.
RUN useradd -m modelos && chown -R modelos /app/dbt
USER modelos
ENV PYTHONUNBUFFERED=1 DO_NOT_TRACK=1
CMD ["python", "executar.py"]
