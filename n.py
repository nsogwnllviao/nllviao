from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score
from sklearn.preprocessing import LabelEncoder
from sklearn.model_selection import train_test_split
import pandas as pd


z=pd.read_csv("meow.csv")
df=pd.DataFrame(z)

x=df[["math" , "iq" , "money" , "hardwork"]]
ylinear=df["score"]#nomerical
le=LabelEncoder()
df["class"]=le.fit_transform(df["class"])
ylogistic=df["class"]#unnomerical->it's classify, exp:[good, bad, normal , idiot, Ai-dev]


xtrain, xtest , ytrain , ytest = train_test_split(x , ylogistic)

modellogistic=LogisticRegression()
modellogistic.fit(xtrain , ytrain)

ypred=modellogistic.predict(xtest)
acc=accuracy_score(ytest , ypred)

new=[1,2,3,4]
v=modellogistic.predict([new])
print(le.inverse_transform(v)[0])